import { describe, expect, it, vi } from 'vitest';
import { FRAGMENTS_PER_LEVEL } from '@domain/level/LevelDefinition';
import { LEVEL_IDS } from '@domain/shared/ids';
import { JsonLevelRepository } from '@infrastructure/levels/JsonLevelRepository';
import { parseLevel } from '@infrastructure/levels/parseLevel';

type Json = Record<string, unknown>;

/** O menor arquivo válido. Cada teste estraga só um pedaço. */
function validLevel(change: Json = {}): Json {
  return {
    schemaVersion: 1,
    id: 'forest-1',
    world: 'forest',
    name: 'Teste',
    objective: { type: 'reach_portal' },
    targetSeconds: 60,
    start: { position: [0, 0, 5] },
    bounds: { min: [-30, -8, -30], max: [30, 20, 30] },
    terrain: {
      valley: -12,
      hills: 5,
      seed: 1,
      grounds: [{ id: 'ground', position: [0, 0, 0], size: [20, 20] }],
      walls: [],
    },
    platforms: [
      { id: 'a', model: 'platform', position: [0, 0.8, -13] },
      {
        id: 'b',
        model: 'platform_small',
        position: [5, 1, -13],
        move: { to: [9, 1, -13], seconds: 6 },
      },
      { id: 'c', model: 'block', position: [0, 1, -18], size: [4, 2, 4] },
    ],
    decoration: { props: [], scatter: [] },
    collectibles: Array.from({ length: FRAGMENTS_PER_LEVEL }, (_, i) => ({
      id: `f${String(i)}`,
      kind: 'fragment',
      position: [i % 5, 1, 0],
    })),
    enemies: [],
    hazards: [],
    checkpoints: [{ id: 'save', position: [3, 0, 3], turn: 90 }],
    exit: { kind: 'portal', position: [0, 0, -5] },
    ...change,
  };
}

function issuesOf(data: unknown): string[] {
  const level = parseLevel(data);
  return level.ok ? [] : level.error.map(({ path, message }) => `${path}: ${message}`);
}

describe('Formato da fase', () => {
  it('aceita um arquivo válido e completa o que é opcional', () => {
    const level = parseLevel(validLevel());
    if (!level.ok) throw new Error(JSON.stringify(level.error));
    const [fixed, moving, block] = level.value.platforms;
    expect(fixed).toMatchObject({ path: null, size: { x: 4, z: 4 } });
    expect(moving?.path).toMatchObject({ from: { x: 5 }, to: { x: 9 }, periodSeconds: 6 });
    expect(block?.size).toEqual({ x: 4, y: 2, z: 4 });
    expect(level.value.start.turnDegrees).toBe(0);
  });

  it('lê patrulha, barris e lançadores', () => {
    const level = parseLevel(
      validLevel({
        enemies: [
          { id: 'e1', kind: 'crawler', position: [5, 0, -5], patrol: 1.5 },
          { id: 'e2', kind: 'crawler', position: [-5, 0, -5] },
        ],
        hazards: [{ id: 'l', kind: 'launcher', position: [8, 0, 8], turn: 180, interval: 3 }],
        breakables: [{ id: 'barrel', kind: 'barrel', position: [6, 0, 6] }],
      }),
    );
    if (!level.ok) throw new Error(JSON.stringify(level.error));
    expect(level.value.enemies.map(({ patrolRadius }) => patrolRadius)).toEqual([1.5, 3]);
    expect(level.value.hazards[0]).toMatchObject({ turnDegrees: 180, intervalSeconds: 3 });
    expect(level.value.breakables).toHaveLength(1);
  });

  it('recusa ritmo em espinhos, tiro rápido demais e elementos sem chão', () => {
    const at = { position: [0, 0, 0] };
    expect(
      issuesOf(
        validLevel({
          hazards: [
            { id: 's', kind: 'spikes', ...at, interval: 2 },
            { id: 'l', kind: 'launcher', ...at, interval: 0.5 },
          ],
        }),
      ).map((issue) => issue.split(':')[0]),
    ).toEqual(['hazards[0].interval', 'hazards[1].interval']);
    expect(
      issuesOf(
        validLevel({
          enemies: [{ id: 'e', kind: 'crawler', position: [15, 0, 0] }],
          breakables: [{ id: 'barrel', kind: 'barrel', position: [0, 3, 0] }],
        }),
      ).map((issue) => issue.split(':')[0]),
    ).toEqual(['enemies[0].position', 'breakables[0].position']);
  });

  it('lê zonas, vento, lava, ondas, tempestade e lajes que desabam', () => {
    const base = validLevel();
    const level = parseLevel({
      ...base,
      terrain: {
        ...(base.terrain as Json),
        walls: [{ position: [0, 5, 0], size: [2, 2, 2], rock: true }],
        zones: [{ id: 'ice', surface: 'ice', position: [5, 0, 5], size: [4, 3] }],
        water: -12.5,
        ponds: [{ position: [3, 0, 4], size: [6, 5] }],
      },
      platforms: [{ id: 'a', model: 'platform_small', position: [0, 0.8, -12], collapses: true }],
      enemies: [{ id: 'e', kind: 'crawler', position: [2, 0, 2], appearsAt: 12 }],
      hazards: [{ id: 'i', kind: 'icicle', position: [0, 6, 0] }],
      wind: { turn: 90, speed: 2, calm: 6, gust: 2 },
      lava: { level: -6, rise: { to: 4, speed: 0.3, delay: 5 } },
      storm: true,
    });
    if (!level.ok) throw new Error(JSON.stringify(level.error));
    const { terrain, platforms, enemies, hazards, wind, lava, storm } = level.value;
    expect(terrain.walls[0]?.isRock).toBe(true);
    expect(terrain.zones[0]).toMatchObject({ surface: 'ice', width: 4, depth: 3 });
    expect(terrain.water).toBe(-12.5);
    expect(terrain.ponds).toEqual([{ position: { x: 3, y: 0, z: 4 }, width: 6, depth: 5 }]);
    expect(platforms[0]?.collapses).toBe(true);
    expect(enemies[0]?.appearsAt).toBe(12);
    expect(hazards[0]?.kind).toBe('icicle');
    expect(wind).toEqual({ turnDegrees: 90, speed: 2, calmSeconds: 6, gustSeconds: 2 });
    expect(lava).toEqual({ level: -6, rise: { to: 4, speed: 0.3, delaySeconds: 5 } });
    expect(storm).toBe(true);
  });

  it('só a laje pequena e parada pode desabar; vento forte demais e bandeira torta são erro', () => {
    const slab = { id: 'a', model: 'platform', position: [0, 0.8, -13], collapses: true };
    expect(issuesOf(validLevel({ platforms: [slab] }))[0]).toContain('platforms[0].collapses');
    const move = { to: [4, 0.8, -13], seconds: 5 };
    const moving = { ...slab, model: 'platform_small', move };
    expect(issuesOf(validLevel({ platforms: [moving] }))[0]).toContain('platforms[0].collapses');
    expect(issuesOf(validLevel({ wind: { speed: 9, calm: 6, gust: 2 } }))[0]).toContain(
      'wind.speed',
    );
    expect(issuesOf(validLevel({ storm: 'sim' }))[0]).toContain('storm: esperava true ou false');
    expect(issuesOf(validLevel({ lava: { level: -6 } }))).toEqual([]);
  });

  it('indica o número exato que está errado', () => {
    const platforms = [
      { id: 'a', model: 'platform', position: [0, 0, 0] },
      { id: 'b', model: 'platform', position: [0, 'alto', 0] },
    ];
    expect(issuesOf(validLevel({ platforms }))).toEqual([
      'platforms[1].position[1]: esperava um número, recebeu "alto"',
    ]);
  });

  it('mostra todos os problemas de uma vez', () => {
    const issues = issuesOf(
      validLevel({ name: '', targetSeconds: -1, start: { position: [0, 0] }, enemies: 'nenhum' }),
    );
    expect(issues.map((issue) => issue.split(':')[0])).toEqual([
      'name',
      'targetSeconds',
      'start.position',
      'enemies',
    ]);
  });

  it.each<[string, Json, string]>([
    ['campo faltando', { bounds: undefined }, 'bounds: esperava um objeto, recebeu nada'],
    ['campo com nome errado', { plataforms: [] }, 'plataforms: campo desconhecido'],
    ['versão futura', { schemaVersion: 2 }, 'schemaVersion: esta versão do jogo lê apenas 1'],
    ['número quebrado', { schemaVersion: 1.5 }, 'schemaVersion: esperava um inteiro'],
    ['fase desconhecida', { id: 'lua-1' }, 'id: esperava forest-1 | '],
    ['mundo trocado', { world: 'ice' }, 'world: não combina com o id forest-1'],
    ['objetivo desconhecido', { objective: { type: 'dormir' } }, 'objective.type: esperava'],
    [
      'quantidade zero',
      { objective: { type: 'collect_keys', required: 0 } },
      'objective.required: esperava um número a partir de 1',
    ],
    [
      'peça do kit com tamanho',
      { platforms: [{ id: 'a', model: 'platform', position: [0, 0, 0], size: [1, 1, 1] }] },
      'platforms[0].size: a peça platform tem tamanho fixo',
    ],
    [
      'bloco móvel',
      {
        platforms: [
          {
            id: 'a',
            model: 'block',
            position: [0, 0, 0],
            size: [1, 1, 1],
            move: { to: [1, 0, 0], seconds: 3 },
          },
        ],
      },
      'platforms[0].move: um bloco não se move',
    ],
    [
      'planta que não existe',
      { decoration: { props: [{ model: 'cacto', position: [0, 0, 0], scale: 1 }], scatter: [] } },
      'decoration.props[0].model: esperava tree | ',
    ],
    [
      'escala invertida',
      {
        decoration: {
          props: [],
          scatter: [
            {
              model: 'fern',
              on: 'ground',
              area: { center: [0, 0], size: [5, 5] },
              density: 5,
              seed: 1,
              scale: [2, 1],
            },
          ],
        },
      },
      'decoration.scatter[0].scale: a mínima é maior que a máxima',
    ],
    [
      'giro impossível',
      { start: { position: [0, 0, 0], turn: 900 } },
      'start.turn: esperava um número de -360 a 360',
    ],
  ])('recusa %s', (_name, change, expected) => {
    expect(issuesOf(validLevel(change)).join('\n')).toContain(expected);
  });

  it.each([null, 42, [], 'texto'])('recusa um arquivo que nem objeto é: %j', (data) => {
    expect(issuesOf(data)[0]).toMatch(/^\(arquivo\): esperava um objeto/);
  });

  it.each<[Json, object]>([
    [
      { type: 'survive', seconds: 60 },
      { type: 'survive', seconds: 60 },
    ],
    [
      { type: 'open_chest', timeLimitSeconds: 75 },
      { type: 'open_chest', timeLimitSeconds: 75 },
    ],
  ])('lê o objetivo %j', (objective, expected) => {
    const exit = { kind: 'chest', position: [0, 0, -5], turn: 45 };
    const level = parseLevel(validLevel({ objective, exit }));
    if (!level.ok) throw new Error(JSON.stringify(level.error));
    expect(level.value.objective).toEqual(expected);
    expect(level.value.exit).toMatchObject({ kind: 'chest', turnDegrees: 45 });
  });

  it('lê a arena, as ladeiras e quem só aparece quando é invocado', () => {
    const level = parseLevel(
      validLevel({
        objective: { type: 'defeat_boss' },
        collectibles: [],
        boss: {
          position: [0, 0, 0],
          radius: 8,
          pillars: [{ id: 'pillar', position: [5, 0, 0] }],
        },
        enemies: [{ id: 'minion', kind: 'crawler', position: [3, 0, 3], appearsAt: 'summoned' }],
      }),
    );
    if (!level.ok) throw new Error(JSON.stringify(level.error));
    expect(level.value.boss).toMatchObject({ turnDegrees: 0, radius: 8 });
    expect(level.value.boss?.pillars).toHaveLength(1);
    expect(level.value.enemies[0]?.appearsAt).toBe('summoned');
    expect(level.value.terrain.ramps).toEqual([]);
    expect(level.value.terrain).toMatchObject({ water: null, ponds: [] });
  });
});

describe('JsonLevelRepository', () => {
  const file = (data: unknown) => ({ './data/forest-1.json': () => Promise.resolve(data) });

  it('entrega a fase validada e sabe quais existem', async () => {
    const levels = new JsonLevelRepository(vi.fn(), file(validLevel()));
    expect(levels.available).toEqual(['forest-1']);
    expect(await levels.get('forest-1')).toMatchObject({ ok: true, value: { name: 'Teste' } });
    expect(await levels.get('ice-1')).toEqual({ ok: false, error: 'level_not_found' });
  });

  it('avisa o motivo quando a fase é inválida', async () => {
    const onInvalid = vi.fn();
    const levels = new JsonLevelRepository(onInvalid, file(validLevel({ name: 7 })));
    expect(await levels.get('forest-1')).toEqual({ ok: false, error: 'level_invalid' });
    expect(onInvalid).toHaveBeenCalledWith('forest-1', [
      { path: 'name', message: 'esperava um texto, recebeu 7' },
    ]);
  });

  it('o jogo traz as vinte fases, todas válidas', async () => {
    const levels = new JsonLevelRepository(vi.fn());
    expect(levels.available).toEqual(LEVEL_IDS);
    for (const id of levels.available) expect((await levels.get(id)).ok, id).toBe(true);
  });
});
