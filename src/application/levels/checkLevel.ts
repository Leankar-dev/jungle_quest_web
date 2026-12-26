import { FRAGMENTS_PER_LEVEL } from '@domain/level/LevelDefinition';
import { type Vec3 } from '@domain/shared/Vec3';
import { BOSSES, ICICLES_PER_SLAM } from '@application/systems/boss/bossConfig';
import { checkpointSpawn, type LevelExit, type LevelIssue, type LevelLayout } from './LevelLayout';
import {
  covers,
  firmSurfaces,
  groundSurface,
  isOnFirmGround,
  platformSurface,
  zoneSurface,
} from './surfaces';
import { SURFACES } from '@application/systems/world/surfaceProfiles';

/** Distância mínima da borda para um lugar onde se aparece de repente. */
const SPAWN_MARGIN = 0.5;
const ROUNDING_SLACK = 1e-6;
const RAMP_DEGREES = [8, 32] as const;
const MIN_PILLARS = 4;
/** Duas pancadas seguidas soltam seis; ainda precisa sobrar alguma. */
const MIN_ICICLES = ICICLES_PER_SLAM * 2 + 2;

/** Regras de sentido: cada campo pode estar certo sozinho, e a fase ainda assim não funcionar. */
export function checkLevel(layout: LevelLayout): readonly LevelIssue[] {
  return [
    ...checkIds(layout),
    ...checkFragments(layout),
    ...checkObjective(layout),
    ...checkFirmGround(layout),
    ...checkBounds(layout),
    ...checkCliffs(layout),
    ...checkZones(layout),
    ...checkRamps(layout),
    ...checkLava(layout),
  ];
}

function checkIds(layout: LevelLayout): LevelIssue[] {
  const lists = {
    'terrain.grounds': layout.terrain.grounds,
    'terrain.zones': layout.terrain.zones,
    platforms: layout.platforms,
    collectibles: layout.collectibles,
    enemies: layout.enemies,
    hazards: layout.hazards,
    breakables: layout.breakables,
    checkpoints: layout.checkpoints,
    'terrain.ramps': layout.terrain.ramps,
    'boss.pillars': layout.boss?.pillars ?? [],
  };
  const firstUse = new Map<string, string>();
  const issues: LevelIssue[] = [];
  for (const [list, elements] of Object.entries(lists)) {
    elements.forEach(({ id }, i) => {
      const path = `${list}[${String(i)}].id`;
      const first = firstUse.get(id);
      if (first) issues.push({ path, message: `"${id}" já foi usado em ${first}` });
      else firstUse.set(id, path);
    });
  }
  return issues;
}

function checkFragments({ collectibles, objective }: LevelLayout): LevelIssue[] {
  // Contra um chefe, a segunda estrela é a dos corações: não há o que explorar.
  if (objective.type === 'defeat_boss') return [];
  const count = collectibles.filter(({ kind }) => kind === 'fragment').length;
  if (count === FRAGMENTS_PER_LEVEL) return [];
  const message = `são ${String(FRAGMENTS_PER_LEVEL)} fragmentos por fase; há ${String(count)}`;
  return [{ path: 'collectibles', message }];
}

function checkObjective(layout: LevelLayout): LevelIssue[] {
  const { objective, collectibles, enemies, exit, boss } = layout;
  const needs = (required: number, available: number, what: string): LevelIssue[] =>
    available >= required
      ? []
      : [
          {
            path: 'objective.required',
            message: `pede ${String(required)} ${what}, mas a fase só tem ${String(available)}`,
          },
        ];
  const needsExit = (kind: LevelExit['kind'], name: string): LevelIssue[] =>
    exit?.kind === kind
      ? []
      : [{ path: 'exit', message: `o objetivo ${objective.type} precisa de um ${name}` }];
  const needsPortal = needsExit('portal', 'portal');
  if (boss && objective.type !== 'defeat_boss') {
    return [{ path: 'boss', message: 'só vale com o objetivo defeat_boss' }];
  }

  switch (objective.type) {
    case 'reach_portal':
      return needsPortal;
    case 'collect_keys': {
      const keys = collectibles.filter(({ kind }) => kind === 'key').length;
      return [...needs(objective.required, keys, 'chaves'), ...needsPortal];
    }
    case 'defeat_enemies':
      return needs(objective.required, enemies.length, 'inimigos');
    case 'survive':
      return [];
    case 'open_chest':
      return needsExit('chest', 'baú');
    case 'defeat_boss':
      return [...needsPortal, ...checkArena(layout)];
  }
}

/** A arena precisa ter chão sob o chefe e o que o atordoa; senão, a luta não teria fim. */
function checkArena(layout: LevelLayout): LevelIssue[] {
  const { boss, terrain, hazards, lava } = layout;
  if (!boss) return [{ path: 'boss', message: 'o objetivo defeat_boss precisa de um chefe' }];
  const issues: LevelIssue[] = [];
  const { x, z } = boss.position;
  // Ele não cai nem sobe degraus: o círculo inteiro precisa estar em um só bloco de chão.
  const floor = terrain.grounds
    .map(groundSurface)
    .find(({ y }) => Math.abs(y - boss.position.y) < ROUNDING_SLACK);
  if (!floor || !covers(floor, x, z, boss.radius)) {
    issues.push({ path: 'boss.radius', message: 'o círculo do chefe sai do bloco de chão' });
  }
  boss.pillars.forEach(({ position }, i) => {
    if (Math.hypot(position.x - x, position.z - z) < boss.radius) return;
    issues.push({ path: `boss.pillars[${String(i)}].position`, message: 'fora do alcance dele' });
  });
  const { stun, enrage } = BOSSES[layout.world];
  if (stun === 'broken_pillar' && boss.pillars.length < MIN_PILLARS) {
    issues.push({ path: 'boss.pillars', message: `precisa de ${String(MIN_PILLARS)} pilares` });
  }
  const icicles = hazards.filter(({ kind }) => kind === 'icicle').length;
  if (stun === 'fallen_icicle' && icicles < MIN_ICICLES) {
    issues.push({ path: 'hazards', message: `precisa de ${String(MIN_ICICLES)} estalactites` });
  }
  if (enrage === 'rising_lava' && !lava) {
    issues.push({ path: 'lava', message: 'este chefe faz a lava subir' });
  }
  if (enrage === 'summon' && !layout.enemies.some(({ appearsAt }) => appearsAt === 'summoned')) {
    issues.push({
      path: 'enemies',
      message: 'este chefe invoca inimigos ("appearsAt": "summoned")',
    });
  }
  return issues;
}

function checkFirmGround(layout: LevelLayout): LevelIssue[] {
  const surfaces = firmSurfaces(layout);
  const bad = placesToStand(layout).filter(
    ([, position]) => !isOnFirmGround(surfaces, position, SPAWN_MARGIN),
  );
  return [...new Set(bad.map(([path]) => path))].map((path) => ({
    path,
    message: 'não está sobre chão firme (ou está perto demais da borda)',
  }));
}

/** O chão é desenhado como penhasco até o vale: por cima de outro piso, viraria parede sem colisão. */
function checkCliffs({ terrain, platforms }: LevelLayout): LevelIssue[] {
  const floors = [
    ...terrain.grounds.map((ground) => ({ id: ground.id, area: groundSurface(ground) })),
    ...platforms.map((platform) => ({
      id: platform.id,
      area: platformSurface(platform, platform.position),
    })),
  ];
  return terrain.grounds.flatMap((ground, i) => {
    const top = groundSurface(ground);
    return floors
      .filter(
        ({ area }) =>
          area.y < top.y &&
          Math.abs(area.x - top.x) < (area.width + top.width) / 2 - ROUNDING_SLACK &&
          Math.abs(area.z - top.z) < (area.depth + top.depth) / 2 - ROUNDING_SLACK,
      )
      .map(({ id }) => ({
        path: `terrain.grounds[${String(i)}]`,
        message: `passa por cima de ${id}; no alto, use uma plataforma block`,
      }));
  });
}

/** Uma zona é um pedaço de um chão, e ninguém pode nascer em areia movediça ou lava. */
function checkZones(layout: LevelLayout): LevelIssue[] {
  const { grounds, zones } = layout.terrain;
  return zones.flatMap((zone, i): LevelIssue[] => {
    const path = `terrain.zones[${String(i)}]`;
    const area = zoneSurface(zone);
    const isInside = grounds
      .map(groundSurface)
      .some(
        (ground) =>
          ground.y === area.y &&
          Math.abs(area.x - ground.x) <= (ground.width - area.width) / 2 + ROUNDING_SLACK &&
          Math.abs(area.z - ground.z) <= (ground.depth - area.depth) / 2 + ROUNDING_SLACK,
      );
    const outside = isInside
      ? []
      : [{ path, message: 'precisa caber inteira em um só bloco de chão, na mesma altura' }];
    const { burns, sinkSpeed } = SURFACES[zone.surface];
    if (!burns && sinkSpeed === 0) return outside;
    const caught = placesToStand(layout).filter(
      ([, { x, y, z }]) => Math.abs(y - area.y) < 1 && covers(area, x, z, -SPAWN_MARGIN),
    );
    return [
      ...outside,
      ...caught.map(([place]) => ({ path: place, message: `está sobre ${zone.id}` })),
    ];
  });
}

/** Íngreme demais vira parede; quase plana, ninguém desliza. E ela liga dois chãos. */
function checkRamps({ terrain }: LevelLayout): LevelIssue[] {
  return terrain.ramps.flatMap(({ top, bottom }, i): LevelIssue[] => {
    const path = `terrain.ramps[${String(i)}]`;
    const run = Math.abs(bottom.z - top.z);
    const degrees = (Math.atan2(top.y - bottom.y, run) * 180) / Math.PI;
    const [min, max] = RAMP_DEGREES;
    if (top.x !== bottom.x) return [{ path, message: 'desce ao longo de Z: x é igual nas pontas' }];
    if (degrees >= min && degrees <= max) return [];
    return [{ path, message: `precisa descer de ${String(min)}° a ${String(max)}°` }];
  });
}

/** A lava começa abaixo de tudo em que se pisa; senão, a fase já nasceria perdida. */
function checkLava({ lava, terrain, platforms }: LevelLayout): LevelIssue[] {
  if (!lava) return [];
  const lowest = Math.min(...[...terrain.grounds, ...platforms].map(({ position }) => position.y));
  const issues: LevelIssue[] = [];
  if (lava.level >= lowest) {
    issues.push({ path: 'lava.level', message: `cobre um piso, a ${String(lowest)} m` });
  }
  if (lava.level <= terrain.valley) {
    issues.push({ path: 'lava.level', message: 'precisa ficar acima de terrain.valley' });
  }
  if (lava.rise && lava.rise.to <= lava.level) {
    issues.push({ path: 'lava.rise.to', message: 'precisa ficar acima de lava.level' });
  }
  return issues;
}

/** Onde alguém ou algo aparece parado, com o endereço no arquivo. */
function placesToStand(layout: LevelLayout): readonly (readonly [string, Vec3])[] {
  return [
    ['start.position', layout.start.position],
    ...layout.checkpoints.flatMap((checkpoint, i) => {
      const path = `checkpoints[${String(i)}].position`;
      return [
        [path, checkpoint.position],
        [path, checkpointSpawn(checkpoint)],
      ] as const;
    }),
    ...layout.enemies.map(
      ({ position }, i) => [`enemies[${String(i)}].position`, position] as const,
    ),
    ...layout.breakables.map(
      ({ position }, i) => [`breakables[${String(i)}].position`, position] as const,
    ),
    ...(layout.exit ? [['exit.position', layout.exit.position] as const] : []),
  ];
}

function checkBounds(layout: LevelLayout): LevelIssue[] {
  const { min, max } = layout.bounds;
  const lists = {
    'terrain.grounds': layout.terrain.grounds,
    platforms: layout.platforms,
    collectibles: layout.collectibles,
    enemies: layout.enemies,
    hazards: layout.hazards,
    breakables: layout.breakables,
  };
  const valley: LevelIssue[] =
    layout.terrain.valley < min.y
      ? []
      : [{ path: 'terrain.valley', message: 'precisa ficar abaixo de bounds.min[1]' }];
  const outside = Object.entries(lists).flatMap(([list, elements]) =>
    elements.flatMap(({ position }, i) =>
      (['x', 'y', 'z'] as const).flatMap((axis, index) =>
        position[axis] > min[axis] && position[axis] < max[axis]
          ? []
          : [
              {
                path: `${list}[${String(i)}].position[${String(index)}]`,
                message: `fora dos limites da fase (${String(min[axis])} a ${String(max[axis])})`,
              },
            ],
      ),
    ),
  );
  return [...valley, ...outside];
}
