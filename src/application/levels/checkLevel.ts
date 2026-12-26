import { FRAGMENTS_PER_LEVEL } from '@domain/level/LevelDefinition';
import { type Vec3 } from '@domain/shared/Vec3';
import { checkpointSpawn, type LevelIssue, type LevelLayout } from './LevelLayout';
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

function checkFragments({ collectibles }: LevelLayout): LevelIssue[] {
  const count = collectibles.filter(({ kind }) => kind === 'fragment').length;
  if (count === FRAGMENTS_PER_LEVEL) return [];
  const message = `são ${String(FRAGMENTS_PER_LEVEL)} fragmentos por fase; há ${String(count)}`;
  return [{ path: 'collectibles', message }];
}

function checkObjective({ objective, collectibles, enemies, exit }: LevelLayout): LevelIssue[] {
  const needs = (required: number, available: number, what: string): LevelIssue[] =>
    available >= required
      ? []
      : [
          {
            path: 'objective.required',
            message: `pede ${String(required)} ${what}, mas a fase só tem ${String(available)}`,
          },
        ];
  const needsPortal: LevelIssue[] = exit
    ? []
    : [{ path: 'exit', message: `o objetivo ${objective.type} precisa de um portal` }];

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
    case 'defeat_boss':
      return [
        {
          path: 'objective.type',
          message: `o formato ainda não tem como cumprir ${objective.type}`,
        },
      ];
  }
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
