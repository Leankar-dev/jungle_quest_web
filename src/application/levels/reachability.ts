import { DEFAULT_MOVEMENT } from '@application/systems/player/MovementConfig';
import { type Vec3 } from '@domain/shared/Vec3';
import { type LevelIssue, type LevelLayout, type Ramp } from './LevelLayout';
import { gapBetween, groundSurface, platformSurface, type Surface } from './surfaces';

/** Limites de docs/00-visao-do-jogo.md: cerca de 80% do que o explorador consegue. */
export const JUMP_LIMITS = { runGap: 2.6, sprintGap: 4, rise: 1.3 } as const;
/** Degrau que se sobe andando, com folga sobre os 0,35 m da física. */
const STEP_HEIGHT = 0.3;
/** Um item pode flutuar até aqui acima do piso, ou ao lado dele. */
const ITEM_REACH_UP = 2.7;
const ITEM_REACH_SIDE = 2.2;

export type JumpStyle = 'walk' | 'run' | 'sprint';

/** O jeito mais fácil de chegar a um piso. */
export interface Jump {
  readonly from: string;
  readonly to: string;
  readonly gap: number;
  readonly rise: number;
  readonly style: JumpStyle;
}

export interface ReachabilityReport {
  readonly jumps: readonly Jump[];
  readonly issues: readonly LevelIssue[];
}

interface Place {
  readonly path: string;
  /** Uma plataforma móvel vale nas duas pontas do trajeto. */
  readonly surfaces: readonly Surface[];
}

/** Descobre, a partir do início, tudo aonde se chega sem passar dos limites de pulo. */
export function checkReachability(layout: LevelLayout): ReachabilityReport {
  const places = placesOf(layout);
  const start = places.find(({ surfaces }) =>
    surfaces.some((surface) => isWithinReach(surface, layout.start.position, 0)),
  );
  if (!start) {
    return { jumps: [], issues: [{ path: 'start.position', message: 'não está sobre um piso' }] };
  }

  const { reached, jumps } = explore(places, start);
  const issues: LevelIssue[] = places
    .filter((place) => !reached.has(place))
    .map((place) => ({ path: place.path, message: describeUnreachable(place, reached) }));

  const required = [
    ...layout.collectibles.map(({ kind, position }, i) => ({
      path: `collectibles[${String(i)}]`,
      position,
      // Um fragmento perdido custa uma estrela; uma chave perdida trava a fase.
      blocksLevel: kind === 'key',
    })),
    ...layout.enemies.map(({ position }, i) => ({
      path: `enemies[${String(i)}]`,
      position,
      blocksLevel: true,
    })),
    ...(layout.exit ? [{ path: 'exit', position: layout.exit.position, blocksLevel: true }] : []),
  ];
  for (const { path, position, blocksLevel } of required) {
    const homes = places.filter(({ surfaces }) =>
      surfaces.some((surface) => isWithinReach(surface, position, ITEM_REACH_SIDE)),
    );
    if (!homes.some((home) => reached.has(home))) {
      issues.push({ path, message: 'fora do alcance de qualquer piso' });
    } else if (blocksLevel) {
      const trap = [...reached].find((place) => !canReachAny(places, place, homes));
      if (trap) issues.push({ path, message: `sem volta para quem desceu até ${trap.path}` });
    }
  }
  return { jumps, issues };
}

/** Vão máximo para uma diferença de altura: subir gasta parte do tempo de voo. */
export function maxGap(limit: number, rise: number): number {
  if (rise <= 0) return limit;
  return (limit * airTime(rise)) / airTime(0);
}

/** Tempo até descer à altura `rise`, vindo do ponto mais alto do pulo. */
function airTime(rise: number): number {
  const { gravity, jumpHeight, fallGravityScale } = DEFAULT_MOVEMENT;
  const up = Math.sqrt((2 * jumpHeight) / gravity);
  return up + Math.sqrt((2 * Math.max(0, jumpHeight - rise)) / (gravity * fallGravityScale));
}

function placesOf({ terrain, platforms }: LevelLayout): readonly Place[] {
  return [
    ...terrain.grounds.map((ground, i) => ({
      path: `terrain.grounds[${String(i)}]`,
      surfaces: [groundSurface(ground)],
    })),
    ...terrain.ramps.map((ramp, i) => ({
      path: `terrain.ramps[${String(i)}]`,
      surfaces: rampStrips(ramp),
    })),
    ...platforms.map((platform, i) => ({
      path: `platforms[${String(i)}]`,
      surfaces: (platform.path ? [platform.path.from, platform.path.to] : [platform.position]).map(
        (position) => platformSurface(platform, position),
      ),
    })),
  ];
}

/** A ladeira em fatias planas de cerca de 1 m: as contas de alcance só conhecem pisos planos. */
function rampStrips({ top, bottom, width }: Ramp): readonly Surface[] {
  const run = bottom.z - top.z;
  const count = Math.ceil(Math.abs(run));
  return Array.from({ length: count + 1 }, (_, i) => {
    const along = i / count;
    const y = top.y + (bottom.y - top.y) * along;
    return { x: top.x, y, z: top.z + run * along, width, depth: 0 };
  });
}

/** Cresce sempre pelo pulo mais fácil: o que sobra em `jumps` é o que a fase realmente exige. */
function explore(places: readonly Place[], start: Place) {
  const reached = new Set([start]);
  const jumps: Jump[] = [];
  for (;;) {
    let next: { place: Place; jump: Jump } | null = null;
    for (const place of places) {
      if (reached.has(place)) continue;
      for (const from of reached) {
        const jump = easiestJump(from, place);
        if (jump && (!next || effort(jump) < effort(next.jump))) next = { place, jump };
      }
    }
    if (!next) return { reached, jumps };
    reached.add(next.place);
    jumps.push(next.jump);
  }
}

const effort = ({ gap, rise }: Jump): number =>
  gap / JUMP_LIMITS.sprintGap + Math.max(0, rise) / JUMP_LIMITS.rise;

function easiestJump(from: Place, to: Place): Jump | null {
  let best: Jump | null = null;
  for (const a of from.surfaces) {
    for (const b of to.surfaces) {
      const gap = gapBetween(a, b);
      const rise = b.y - a.y;
      const style = styleOf(gap, rise);
      if (!style) continue;
      const jump = { from: from.path, to: to.path, gap, rise, style };
      if (!best || effort(jump) < effort(best)) best = jump;
    }
  }
  return best;
}

function styleOf(gap: number, rise: number): JumpStyle | null {
  if (gap === 0 && rise <= STEP_HEIGHT) return 'walk';
  if (rise > JUMP_LIMITS.rise) return null;
  if (gap <= maxGap(JUMP_LIMITS.runGap, rise)) return 'run';
  return gap <= maxGap(JUMP_LIMITS.sprintGap, rise) ? 'sprint' : null;
}

function canReachAny(places: readonly Place[], from: Place, targets: readonly Place[]): boolean {
  const { reached } = explore(places, from);
  return targets.some((target) => reached.has(target));
}

function isWithinReach(surface: Surface, { x, y, z }: Vec3, side: number): boolean {
  const height = y - surface.y;
  const point = { x, y, z, width: 0, depth: 0 };
  return height >= -0.5 && height <= ITEM_REACH_UP && gapBetween(surface, point) <= side;
}

function describeUnreachable(place: Place, reached: ReadonlySet<Place>): string {
  let nearest = { gap: Infinity, rise: 0, path: '' };
  for (const { path, surfaces } of reached) {
    for (const a of surfaces) {
      for (const b of place.surfaces) {
        const gap = gapBetween(a, b);
        if (gap < nearest.gap) nearest = { gap, rise: b.y - a.y, path };
      }
    }
  }
  const { gap, rise, path } = nearest;
  const allowed = rise > JUMP_LIMITS.rise ? 0 : maxGap(JUMP_LIMITS.sprintGap, rise);
  return (
    `inalcançável. O mais perto é ${path}: vão de ${gap.toFixed(1)} m e subida de ` +
    `${rise.toFixed(1)} m (limites: vão ${allowed.toFixed(1)} m, subida ${String(JUMP_LIMITS.rise)} m)`
  );
}
