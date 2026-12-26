import { describe, expect, it } from 'vitest';
import { checkLevel } from '@application/levels/checkLevel';
import { type Collectible, type LevelLayout, type Platform } from '@application/levels/LevelLayout';
import { checkReachability, JUMP_LIMITS, maxGap } from '@application/levels/reachability';
import { type Objective } from '@domain/level/Objective';
import { entityId } from '@domain/shared/ids';
import { vec3 } from '@domain/shared/Vec3';
import { testLayout } from '../../doubles/testLayout';

const fragments = (count = 20): Collectible[] =>
  Array.from({ length: count }, (_, i) => ({
    id: entityId(`f${String(i)}`),
    kind: 'fragment',
    position: vec3(i % 8, 1, 0),
  }));
const key = (id: string, x = 0, y = 1, z = 0): Collectible => ({
  id: entityId(id),
  kind: 'key',
  position: vec3(x, y, z),
});
const portal = { kind: 'portal', position: vec3(0, 0, -6), turnDegrees: 0 } as const;

function level(change: Partial<LevelLayout> = {}, objective: Objective = { type: 'reach_portal' }) {
  return testLayout(
    { id: 'forest-1', objective, targetSeconds: 60 },
    { collectibles: fragments(), exit: portal, ...change },
  );
}
const paths = (layout: LevelLayout) => checkLevel(layout).map(({ path }) => path);

describe('Regras de sentido', () => {
  it('aceita uma fase coerente', () => {
    expect(checkLevel(level())).toEqual([]);
  });

  it('exige exatamente 20 fragmentos', () => {
    expect(checkLevel(level({ collectibles: fragments(19) }))).toEqual([
      { path: 'collectibles', message: 'são 20 fragmentos por fase; há 19' },
    ]);
  });

  it('acusa ID repetido, mesmo em listas diferentes', () => {
    const hazards = [{ id: entityId('f3'), kind: 'spikes', position: vec3(0, 0, 3) }] as const;
    expect(checkLevel(level({ hazards }))).toEqual([
      { path: 'hazards[0].id', message: '"f3" já foi usado em collectibles[3].id' },
    ]);
  });

  it('acusa objetivo impossível', () => {
    const keys: Objective = { type: 'collect_keys', required: 3 };
    const collectibles = [...fragments(), key('k1'), key('k2')];
    expect(checkLevel(level({ collectibles }, keys))[0]?.message).toBe(
      'pede 3 chaves, mas a fase só tem 2',
    );
    expect(paths(level({}, { type: 'defeat_enemies', required: 1 }))).toEqual([
      'objective.required',
    ]);
    expect(paths(level({ exit: null }))).toEqual(['exit']);
    expect(paths(level({}, { type: 'open_chest' }))).toEqual(['exit']);
    expect(paths(level({ exit: null }, { type: 'survive', seconds: 30 }))).toEqual([]);
  });

  describe('Arena de chefe', () => {
    const at = (id: string, x: number, z: number) => ({
      id: entityId(id),
      position: vec3(x, 0, z),
    });
    const arena = (change: Partial<LevelLayout> = {}, radius = 9) => {
      const boss = { position: vec3(0, 0, 0), turnDegrees: 0, radius, pillars: [] };
      const summoned = [1, 2].map((n) => ({
        ...at(`minion-${String(n)}`, n, 2),
        kind: 'crawler' as const,
        patrolRadius: 2,
        appearsAt: 'summoned' as const,
      }));
      return paths(
        level({ collectibles: [], boss, enemies: summoned, ...change }, { type: 'defeat_boss' }),
      );
    };

    it('não pede fragmentos, mas pede chefe, portal e chão no círculo inteiro', () => {
      expect(arena()).toEqual([]);
      expect(arena({ boss: null })).toEqual(['boss']);
      expect(arena({ exit: null })).toEqual(['exit']);
      expect(arena({}, 11)).toEqual(['boss.radius']);
      const boss = { position: vec3(0, 0, 0), turnDegrees: 0, radius: 5, pillars: [] };
      expect(paths(level({ boss }))).toEqual(['boss']);
    });

    it('cada chefe exige o que o atordoa e o que ele usa na segunda metade', () => {
      expect(arena({ enemies: [] })).toEqual(['enemies']);
      expect(arena({ world: 'desert' })).toEqual(['boss.pillars']);
      expect(arena({ world: 'ice' })).toEqual(['hazards']);
      expect(arena({ world: 'volcano' })).toEqual(['lava']);
      const pillars = [at('p1', 4, 4), at('p2', -4, 4), at('p3', 4, -4), at('p4', 12, 0)];
      const boss = { position: vec3(0, 0, 0), turnDegrees: 0, radius: 9, pillars };
      expect(arena({ world: 'desert', boss })).toEqual(['boss.pillars[3].position']);
    });
  });

  it('a ladeira desce ao longo de Z, nem plana nem íngreme demais', () => {
    const { terrain } = level();
    const ramp = (drop: number, x = 0) => {
      const [top, bottom] = [vec3(0, 0, -10), vec3(x, -drop, -30)];
      const ramps = [{ id: entityId('slide'), top, bottom, width: 6 }];
      return paths(level({ terrain: { ...terrain, ramps } }));
    };
    expect(ramp(7)).toEqual([]);
    expect(ramp(1)).toEqual(['terrain.ramps[0]']);
    expect(ramp(20)).toEqual(['terrain.ramps[0]']);
    expect(ramp(7, 2)).toEqual(['terrain.ramps[0]']);
  });

  it('exige chão firme no início, no portal e nos checkpoints', () => {
    const checkpoint = (x: number, turnDegrees: number) => ({
      id: entityId(`c${String(x)}`),
      position: vec3(x, 0, 0),
      turnDegrees,
    });
    const layout = level({
      start: { position: vec3(0, 3, 0), turnDegrees: 0 },
      exit: { ...portal, position: vec3(30, 0, 0) },
      // O segundo está no chão, mas quem renasce apareceria fora dele.
      checkpoints: [checkpoint(5, 0), checkpoint(9, 90)],
    });
    expect(paths(layout)).toEqual(['start.position', 'checkpoints[1].position', 'exit.position']);
  });

  it('plataforma móvel não é chão firme', () => {
    const raft: Platform = {
      id: entityId('raft'),
      model: 'platform',
      position: vec3(20, 0, 0),
      size: vec3(4, 1, 4),
      path: { from: vec3(20, 0, 0), to: vec3(25, 0, 0), periodSeconds: 6 },
      collapses: false,
    };
    const checkpoints = [{ id: entityId('c'), position: vec3(20, 0, 0), turnDegrees: 0 }];
    expect(paths(level({ platforms: [raft], checkpoints }))).toEqual(['checkpoints[0].position']);
  });

  it('laje que desaba também não é chão firme', () => {
    const slab: Platform = {
      id: entityId('slab'),
      model: 'platform_small',
      position: vec3(0, 0, -20),
      size: vec3(2, 0.55, 2),
      path: null,
      collapses: true,
    };
    const exit = { ...portal, position: vec3(0, 0, -20) };
    expect(paths(level({ platforms: [slab], exit }))).toEqual(['exit.position']);
  });

  it('um chão não passa por cima de outro piso: o penhasco dele o atravessaria', () => {
    const { terrain } = level();
    const roof = { id: entityId('roof'), position: vec3(8, 9, 8), width: 6, depth: 6 };
    const layout = level({ terrain: { ...terrain, grounds: [...terrain.grounds, roof] } });
    expect(paths(layout)).toEqual(['terrain.grounds[1]']);
  });

  it('a zona cabe em um só chão, e ninguém nasce em areia movediça nem em lava', () => {
    const { terrain } = level();
    const withZone = (surface: 'ice' | 'lava' | 'quicksand', x: number, y = 0) =>
      level({
        terrain: {
          ...terrain,
          zones: [{ id: entityId('zone'), surface, position: vec3(x, y, -6), width: 3, depth: 3 }],
        },
      });
    expect(paths(withZone('ice', 0))).toEqual([]);
    expect(paths(withZone('lava', 4))).toEqual([]);
    expect(paths(withZone('quicksand', 0))).toEqual(['exit.position']);
    expect(paths(withZone('lava', 0))).toEqual(['exit.position']);
    expect(paths(withZone('ice', 60))).toEqual(['terrain.zones[0]']);
    expect(paths(withZone('ice', 0, 1))).toEqual(['terrain.zones[0]']);
  });

  it('a lava começa entre o vale e o piso mais baixo, e só sobe', () => {
    const lava = (at: number, to?: number) =>
      paths(
        level({
          lava: { level: at, rise: to === undefined ? null : { to, speed: 1, delaySeconds: 0 } },
        }),
      );
    expect(lava(-3)).toEqual([]);
    expect(lava(-3, 5)).toEqual([]);
    expect(lava(0)).toEqual(['lava.level']);
    expect(lava(-900)).toEqual(['lava.level']);
    expect(lava(-3, -4)).toEqual(['lava.rise.to']);
  });

  it('acusa elementos fora dos limites e vale alto demais', () => {
    const terrain = { ...level().terrain, valley: 0 };
    const collectibles = [...fragments(19), { ...key('x', 0, 90), kind: 'fragment' as const }];
    expect(paths(level({ terrain, collectibles }))).toEqual([
      'terrain.valley',
      'collectibles[19].position[1]',
    ]);
  });
});

describe('Alcance dos pulos', () => {
  const box = (id: string, x: number, y: number, z: number): Platform => ({
    id: entityId(id),
    model: 'platform',
    position: vec3(x, y, z),
    size: vec3(4, 1, 4),
    path: null,
    collapses: false,
  });
  // O chão de teste termina em z = -10; a plataforma tem 2 m para cada lado.
  const gap = (meters: number, y = 0) => box('p', 0, y, -12 - meters);
  const check = (platforms: Platform[], change: Partial<LevelLayout> = {}) =>
    checkReachability(level({ platforms, ...change }));

  it.each([
    [2.6, 0, 'run'],
    [3.9, 0, 'sprint'],
    [2, 1, 'run'],
    [2.6, 1, 'sprint'],
    [0, 0.2, 'walk'],
  ] as const)('vão de %f m com subida de %f m: %s', (meters, rise, style) => {
    const { jumps, issues } = check([gap(meters, rise)]);
    expect(issues).toEqual([]);
    expect(jumps[0]?.style).toBe(style);
  });

  it.each([
    [4.2, 0],
    [1, 1.4],
    [3.9, 1.2],
  ])('acusa vão de %f m com subida de %f m', (meters, rise) => {
    const [issue] = check([gap(meters, rise)]).issues;
    expect(issue?.path).toBe('platforms[0]');
    expect(issue?.message).toContain(`vão de ${meters.toFixed(1)} m`);
  });

  it('subir encurta o vão permitido; descer não o aumenta', () => {
    expect(maxGap(JUMP_LIMITS.runGap, 1.3)).toBeLessThan(2.2);
    expect(maxGap(JUMP_LIMITS.runGap, -5)).toBe(2.6);
  });

  it('a plataforma móvel liga dois lugares distantes', () => {
    const far = box('far', 0, 0, -28);
    const raft = {
      ...box('raft', 0, 0, -14),
      path: { from: vec3(0, 0, -14), to: vec3(0, 0, -22), periodSeconds: 6 },
      collapses: false,
    };
    expect(check([far]).issues).toHaveLength(1);
    expect(check([far, raft]).issues).toEqual([]);
  });

  it('acusa item fora do alcance e chave que prende quem erra', () => {
    const collectibles = [...fragments(19), { ...key('alto', 0, 6), kind: 'fragment' as const }];
    expect(check([], { collectibles }).issues).toEqual([
      { path: 'collectibles[19]', message: 'fora do alcance de qualquer piso' },
    ]);
    // Quem cai no poço não consegue mais voltar para a chave.
    const pit = box('pit', 0, -4, -13);
    const trapped = check([pit], { collectibles: [key('k', 0, 1, 5)] });
    expect(trapped.issues.map(({ path }) => path)).toEqual(['collectibles[0]', 'exit']);
    expect(trapped.issues[0]?.message).toContain('platforms[0]');
  });

  it('acusa início fora de um piso', () => {
    const start = { position: vec3(40, 0, 0), turnDegrees: 0 };
    expect(check([], { start }).issues[0]?.path).toBe('start.position');
  });
});
