import { FRAGMENTS_PER_LEVEL } from '@domain/level/LevelDefinition';
import { type Vec3 } from '@domain/shared/Vec3';
import { checkpointSpawn, type LevelIssue, type LevelLayout } from './LevelLayout';
import { firmSurfaces, isOnFirmGround } from './surfaces';

/** Distância mínima da borda para um lugar onde se aparece de repente. */
const SPAWN_MARGIN = 0.5;

/** Regras de sentido: cada campo pode estar certo sozinho, e a fase ainda assim não funcionar. */
export function checkLevel(layout: LevelLayout): readonly LevelIssue[] {
  return [
    ...checkIds(layout),
    ...checkFragments(layout),
    ...checkObjective(layout),
    ...checkFirmGround(layout),
    ...checkBounds(layout),
  ];
}

function checkIds(layout: LevelLayout): LevelIssue[] {
  const lists = {
    'terrain.grounds': layout.terrain.grounds,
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
  const places: readonly (readonly [string, Vec3])[] = [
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
  const bad = places.filter(([, position]) => !isOnFirmGround(surfaces, position, SPAWN_MARGIN));
  return [...new Set(bad.map(([path]) => path))].map((path) => ({
    path,
    message: 'não está sobre chão firme (ou está perto demais da borda)',
  }));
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
