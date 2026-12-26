import { checkLevel } from '@application/levels/checkLevel';
import {
  type BossArena,
  type Hazard,
  type LavaSettings,
  type LevelIssue,
  type LevelLayout,
  type Platform,
  type PlatformModel,
  type WindSettings,
} from '@application/levels/LevelLayout';
import { type Objective } from '@domain/level/Objective';
import { entityId, LEVEL_IDS, type LevelId, WORLD_IDS } from '@domain/shared/ids';
import { err, ok, type Result } from '@domain/shared/Result';
import { type Vec3, vec3 } from '@domain/shared/Vec3';
import { DECORATION } from './decorationCatalog';
import { JsonReader } from './JsonReader';

export const SCHEMA_VERSION = 1;

/** Medidas das peças do kit; só o bloco tem tamanho livre. */
const KIT_SIZES: Readonly<Record<Exclude<PlatformModel, 'block'>, Vec3>> = {
  platform: vec3(4, 0.9, 4),
  platform_small: vec3(2, 0.55, 2),
};
const MIN_PLATFORM_SECONDS = 1;
const DEFAULT_PATROL_RADIUS = 3;
/** Com menos, o aviso de um tiro começaria antes do tiro anterior. */
const MIN_LAUNCHER_SECONDS = 1.5;
/** Menor que isto, não há para onde fugir. */
const MIN_ARENA_RADIUS = 5;

/** Única porta de entrada de uma fase. Formato em docs/formato-de-fases.md. */
export function parseLevel(data: unknown): Result<LevelLayout, readonly LevelIssue[]> {
  const issues: LevelIssue[] = [];
  const layout = readLevel(new JsonReader(data, '', issues));
  if (issues.length > 0) return err(issues);
  // As regras de sentido só fazem sentido com todos os campos no lugar.
  const problems = checkLevel(layout);
  return problems.length > 0 ? err(problems) : ok(layout);
}

function readLevel(root: JsonReader): LevelLayout {
  const field = root.object([
    'schemaVersion',
    'id',
    'world',
    'name',
    'objective',
    'targetSeconds',
    'start',
    'bounds',
    'terrain',
    'platforms',
    'decoration',
    'collectibles',
    'enemies',
    'hazards',
    'breakables',
    'checkpoints',
    'exit',
    'wind',
    'lava',
    'storm',
    'boss',
  ]);
  const version = field('schemaVersion');
  if (version.integer(1) !== SCHEMA_VERSION) {
    version.fail(`esta versão do jogo lê apenas ${String(SCHEMA_VERSION)}`);
  }
  const id = field('id').oneOf(LEVEL_IDS as readonly [LevelId, ...LevelId[]]);
  const world = field('world').oneOf(WORLD_IDS);
  if (!id.startsWith(`${world}-`)) field('world').fail(`não combina com o id ${id}`);

  const start = field('start').object(['position', 'turn']);
  const bounds = field('bounds').object(['min', 'max']);
  const decoration = field('decoration').object(['props', 'scatter']);
  const terrain = field('terrain').object([
    'valley',
    'hills',
    'seed',
    'grounds',
    'walls',
    'zones',
    'ramps',
    'water',
    'ponds',
  ]);
  const exit = field('exit');
  const breakables = field('breakables');
  const zones = terrain('zones');
  const wind = field('wind');
  const lava = field('lava');
  const storm = field('storm');
  const ramps = terrain('ramps');
  const water = terrain('water');
  const ponds = terrain('ponds');
  const boss = field('boss');

  return {
    id,
    world,
    name: field('name').text(),
    objective: readObjective(field('objective')),
    targetSeconds: field('targetSeconds').number(1),
    start: { position: readVec3(start('position')), turnDegrees: readTurn(start('turn')) },
    bounds: { min: readVec3(bounds('min')), max: readVec3(bounds('max')) },
    terrain: {
      valley: terrain('valley').number(),
      hills: terrain('hills').number(0),
      seed: terrain('seed').integer(0),
      grounds: terrain('grounds').list((item) => {
        const ground = item.object(['id', 'position', 'size']);
        const [width = 0, depth = 0] = ground('size').numbers(['largura', 'profundidade'], 1);
        return { id: readId(ground('id')), position: readVec3(ground('position')), width, depth };
      }),
      walls: terrain('walls').list((item) => {
        const wall = item.object(['position', 'size', 'rock']);
        return {
          position: readVec3(wall('position')),
          size: readSize(wall('size')),
          isRock: readFlag(wall('rock')),
        };
      }),
      zones: zones.isMissing
        ? []
        : zones.list((item) => {
            const zone = item.object(['id', 'surface', 'position', 'size']);
            const [width = 0, depth = 0] = zone('size').numbers(['largura', 'profundidade'], 1);
            return {
              id: readId(zone('id')),
              surface: zone('surface').oneOf(['ice', 'quicksand', 'lava']),
              position: readVec3(zone('position')),
              width,
              depth,
            };
          }),
      ramps: ramps.isMissing
        ? []
        : ramps.list((item) => {
            const ramp = item.object(['id', 'top', 'bottom', 'width']);
            return {
              id: readId(ramp('id')),
              top: readVec3(ramp('top')),
              bottom: readVec3(ramp('bottom')),
              width: ramp('width').number(2, 30),
            };
          }),
      water: water.isMissing ? null : water.number(),
      ponds: ponds.isMissing
        ? []
        : ponds.list((item) => {
            const pond = item.object(['position', 'size']);
            const [width = 0, depth = 0] = pond('size').numbers(['largura', 'profundidade'], 1);
            return { position: readVec3(pond('position')), width, depth };
          }),
    },
    platforms: field('platforms').list(readPlatform),
    decoration: {
      props: decoration('props').list((item) => {
        const prop = item.object(['model', 'position', 'turn', 'scale']);
        return {
          model: readModel(prop('model')),
          position: readVec3(prop('position')),
          turnDegrees: readTurn(prop('turn')),
          scale: prop('scale').number(0.1, 20),
        };
      }),
      scatter: decoration('scatter').list((item) => {
        const scatter = item.object(['model', 'on', 'area', 'density', 'seed', 'scale', 'clump']);
        const area = scatter('area').object(['center', 'size']);
        const [x = 0, z = 0] = area('center').numbers(['x', 'z']);
        const [width = 0, depth = 0] = area('size').numbers(['largura', 'profundidade'], 0.1);
        const [min = 0, max = 0] = scatter('scale').numbers(['mínima', 'máxima'], 0.1);
        if (min > max) scatter('scale').fail('a mínima é maior que a máxima');
        const clump = scatter('clump');
        return {
          model: readModel(scatter('model')),
          on: scatter('on').oneOf(['ground', 'valley']),
          center: { x, z },
          width,
          depth,
          density: scatter('density').number(0, 200),
          seed: scatter('seed').integer(0),
          scale: [min, max] as const,
          clump: clump.isMissing ? 0 : clump.number(0),
        };
      }),
    },
    collectibles: field('collectibles').list((item) => {
      const collectible = item.object(['id', 'kind', 'position']);
      return {
        id: readId(collectible('id')),
        kind: collectible('kind').oneOf(['fragment', 'key', 'heart']),
        position: readVec3(collectible('position')),
      };
    }),
    enemies: field('enemies').list((item) => {
      const enemy = item.object(['id', 'kind', 'position', 'patrol', 'appearsAt']);
      const patrol = enemy('patrol');
      const appearsAt = enemy('appearsAt');
      return {
        id: readId(enemy('id')),
        kind: enemy('kind').oneOf(['crawler']),
        position: readVec3(enemy('position')),
        patrolRadius: patrol.isMissing ? DEFAULT_PATROL_RADIUS : patrol.number(0, 20),
        appearsAt: appearsAt.isMissing ? null : readArrival(appearsAt),
      };
    }),
    hazards: field('hazards').list(readHazard),
    // Opcional: as fases sem barris não precisam da lista vazia.
    breakables: breakables.isMissing
      ? []
      : breakables.list((item) => {
          const breakable = item.object(['id', 'kind', 'position']);
          return {
            id: readId(breakable('id')),
            kind: breakable('kind').oneOf(['barrel']),
            position: readVec3(breakable('position')),
          };
        }),
    checkpoints: field('checkpoints').list((item) => {
      const checkpoint = item.object(['id', 'position', 'turn']);
      return {
        id: readId(checkpoint('id')),
        position: readVec3(checkpoint('position')),
        turnDegrees: readTurn(checkpoint('turn')),
      };
    }),
    exit: exit.isNull ? null : readExit(exit),
    wind: wind.isMissing ? null : readWind(wind),
    lava: lava.isMissing ? null : readLava(lava),
    storm: readFlag(storm),
    boss: boss.isMissing ? null : readBoss(boss),
  };
}

function readPlatform(item: JsonReader): Platform {
  const platform = item.object(['id', 'model', 'position', 'size', 'move', 'collapses']);
  const model = platform('model').oneOf(['platform', 'platform_small', 'block']);
  const size = platform('size');
  if (model !== 'block' && !size.isMissing) size.fail(`a peça ${model} tem tamanho fixo`);

  const position = readVec3(platform('position'));
  const move = platform('move');
  if (model === 'block' && !move.isMissing) move.fail('um bloco não se move; use platform');
  const collapses = readFlag(platform('collapses'));
  if (collapses && (model !== 'platform_small' || !move.isMissing)) {
    // Correndo, atravessar os 4 m da grande leva mais que os 0,8 s até ela cair.
    platform('collapses').fail('só vale para platform_small parada');
  }
  const path = move.isMissing ? null : { from: position, ...readMove(move) };
  return {
    id: readId(platform('id')),
    model,
    position,
    size: model === 'block' ? readSize(size) : KIT_SIZES[model],
    path,
    collapses,
  };
}

function readHazard(item: JsonReader): Hazard {
  const hazard = item.object(['id', 'kind', 'position', 'turn', 'interval']);
  const kind = hazard('kind').oneOf(['spikes', 'launcher', 'icicle']);
  const base = { id: readId(hazard('id')), position: readVec3(hazard('position')) };
  const [turn, interval] = [hazard('turn'), hazard('interval')];
  if (kind === 'launcher') {
    const intervalSeconds = interval.number(MIN_LAUNCHER_SECONDS);
    return { ...base, kind, turnDegrees: readTurn(turn), intervalSeconds };
  }
  for (const extra of [turn, interval]) if (!extra.isMissing) extra.fail('só vale para launcher');
  return { ...base, kind };
}

function readWind(reader: JsonReader): WindSettings {
  const wind = reader.object(['turn', 'speed', 'calm', 'gust']);
  return {
    turnDegrees: readTurn(wind('turn')),
    // Mais que isto venceria quem corre contra o vento.
    speed: wind('speed').number(0.5, 4),
    calmSeconds: wind('calm').number(2),
    gustSeconds: wind('gust').number(1),
  };
}

function readLava(reader: JsonReader): LavaSettings {
  const lava = reader.object(['level', 'rise']);
  const rise = lava('rise');
  if (rise.isMissing) return { level: lava('level').number(), rise: null };
  const field = rise.object(['to', 'speed', 'delay']);
  return {
    level: lava('level').number(),
    rise: {
      to: field('to').number(),
      speed: field('speed').number(0.05, 2),
      delaySeconds: field('delay').number(0),
    },
  };
}

const readArrival = (reader: JsonReader): number | 'summoned' =>
  reader.isText ? reader.oneOf<'summoned'>(['summoned']) : reader.number(0);

function readBoss(reader: JsonReader): BossArena {
  const boss = reader.object(['position', 'turn', 'radius', 'pillars']);
  const pillars = boss('pillars');
  return {
    position: readVec3(boss('position')),
    turnDegrees: readTurn(boss('turn')),
    radius: boss('radius').number(MIN_ARENA_RADIUS, 30),
    pillars: pillars.isMissing
      ? []
      : pillars.list((item) => {
          const pillar = item.object(['id', 'position']);
          return { id: readId(pillar('id')), position: readVec3(pillar('position')) };
        }),
  };
}

function readMove(reader: JsonReader) {
  const move = reader.object(['to', 'seconds']);
  return {
    to: readVec3(move('to')),
    periodSeconds: move('seconds').number(MIN_PLATFORM_SECONDS),
  };
}

function readExit(reader: JsonReader) {
  const exit = reader.object(['kind', 'position', 'turn']);
  return {
    kind: exit('kind').oneOf(['portal', 'chest']),
    position: readVec3(exit('position')),
    turnDegrees: readTurn(exit('turn')),
  };
}

function readObjective(reader: JsonReader): Objective {
  const objective = reader.object(['type', 'required', 'seconds', 'timeLimitSeconds']);
  const type = objective('type').oneOf([
    'reach_portal',
    'collect_keys',
    'defeat_enemies',
    'survive',
    'open_chest',
    'defeat_boss',
  ]);
  switch (type) {
    case 'reach_portal':
    case 'defeat_boss':
      return { type };
    case 'collect_keys':
    case 'defeat_enemies':
      return { type, required: objective('required').integer(1) };
    case 'survive':
      return { type, seconds: objective('seconds').number(1) };
    case 'open_chest': {
      const limit = objective('timeLimitSeconds');
      return limit.isMissing ? { type } : { type, timeLimitSeconds: limit.number(1) };
    }
  }
}

function readVec3(reader: JsonReader): Vec3 {
  const [x = 0, y = 0, z = 0] = reader.numbers(['x', 'y', 'z']);
  return vec3(x, y, z);
}

function readSize(reader: JsonReader): Vec3 {
  const [x = 0, y = 0, z = 0] = reader.numbers(['largura', 'altura', 'profundidade'], 0.1);
  return vec3(x, y, z);
}

/** Graus em torno do eixo vertical. Ausente vale zero. */
const readTurn = (reader: JsonReader): number => (reader.isMissing ? 0 : reader.number(-360, 360));

const readFlag = (reader: JsonReader): boolean => !reader.isMissing && reader.boolean();

const readId = (reader: JsonReader) => entityId(reader.text());

function readModel(reader: JsonReader): string {
  const [first = '', ...rest] = Object.keys(DECORATION);
  return reader.oneOf([first, ...rest]);
}
