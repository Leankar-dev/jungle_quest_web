import { describe, expect, it } from 'vitest';
import { type LevelLayout } from '@application/levels/LevelLayout';
import { NO_INTENT } from '@application/ports/InputPort';
import { EXIT_ID, LevelPlay } from '@application/systems/LevelPlay';
import { type Objective } from '@domain/level/Objective';
import { entityId } from '@domain/shared/ids';
import { vec3, type Vec3 } from '@domain/shared/Vec3';
import { SeededRandom } from '@infrastructure/system/SeededRandom';
import { createTestGame } from '../../doubles/createTestGame';
import { ScriptedPhysics } from '../../doubles/ScriptedPhysics';
import { testLayout } from '../../doubles/testLayout';

const STEP = 1 / 60;
const STAR = entityId('star');
const KEY = entityId('key');
const HEART = entityId('heart');
const SPIKES = entityId('spikes');
const SAVE = entityId('save');
const FORWARD = { ...NO_INTENT, move: { x: 0, y: 1 } };

async function open(
  objective: Objective = { type: 'reach_portal' },
  change: Partial<LevelLayout> = {},
) {
  const layout = testLayout(
    { id: 'forest-1', objective, targetSeconds: 60 },
    {
      collectibles: [
        { id: STAR, kind: 'fragment', position: vec3(0, 1, 0) },
        { id: KEY, kind: 'key', position: vec3(0, 1, 0) },
        { id: HEART, kind: 'heart', position: vec3(0, 1, 0) },
      ],
      hazards: [{ id: SPIKES, kind: 'spikes', position: vec3(0, 0, -8) }],
      checkpoints: [{ id: SAVE, position: vec3(5, 0, 5), turnDegrees: 90 }],
      exit: { kind: 'portal', position: vec3(0, 0, -5), turnDegrees: 0 },
      ...change,
    },
  );
  const game = createTestGame(undefined, undefined, [layout]);
  const physics = new ScriptedPhysics();
  const play = new LevelPlay({
    layout,
    physics,
    events: game.events,
    clock: game.clock,
    actions: game,
    session: game.session,
    random: new SeededRandom(1),
  });
  await game.play('forest-1');

  const run = (seconds: number, intent = NO_INTENT) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) play.update(STEP, intent);
  };
  const touch = (...ids: (typeof STAR)[]) => {
    physics.touching = ids;
    run(STEP);
    physics.touching = [];
  };
  const walkTo = (position: Vec3) => {
    play.player.motor.teleport(position);
    run(STEP * 2);
  };
  const position = () => play.player.motor.state.position;
  const count = (type: string) => game.types().filter((name) => name === type).length;
  return { game, physics, play, run, touch, walkTo, position, count };
}

describe('Coleta', () => {
  it('o fragmento conta uma vez e some', async () => {
    const { touch, play, count, game } = await open();
    expect(play.isTaken(STAR)).toBe(false);
    touch(STAR);
    touch(STAR);
    expect(count('FragmentCollected')).toBe(1);
    expect(play.isTaken(STAR)).toBe(true);
    expect(game.session.attempt?.run.fragments).toBe(1);
  });

  it('com a vida cheia, o coração continua no lugar; ferido, cura', async () => {
    const { touch, play, game } = await open();
    touch(HEART);
    expect(play.isTaken(HEART)).toBe(false);
    touch(SPIKES);
    expect(game.session.attempt?.vitals.hearts.current).toBe(2);
    touch(HEART);
    expect(play.isTaken(HEART)).toBe(true);
    expect(game.session.attempt?.vitals.hearts.current).toBe(3);
  });
});

describe('Portal e objetivo', () => {
  it('sem as chaves, o portal não abre nem termina a fase', async () => {
    const { touch, play, game, count } = await open({ type: 'collect_keys', required: 1 });
    expect(play.isPortalOpen).toBe(false);
    touch(EXIT_ID);
    expect(game.session.activeAttempt).not.toBeNull();
    touch(KEY);
    expect(play.isPortalOpen).toBe(true);
    touch(EXIT_ID);
    await game.settle();
    expect(count('LevelCompleted')).toBe(1);
  });

  it('na fase de portal, ele já começa aberto, e concluir prende o jogador na comemoração', async () => {
    const { touch, play, run, position, game } = await open();
    expect(play.isPortalOpen).toBe(true);
    touch(EXIT_ID);
    await game.settle();
    const { z } = position();
    run(0.5, FORWARD);
    expect(position().z).toBeCloseTo(z);
    expect(play.player.frameAt(1).pose.legs.state).toBe('victory');
  });
});

describe('Quedas, checkpoint e renascimento', () => {
  it('cair tira 1 coração e devolve ao último chão seguro', async () => {
    const { walkTo, physics, run, position, game } = await open();
    walkTo(vec3(4, 0, 4));
    // Na beirada e perto dos espinhos não vale como lugar seguro.
    walkTo(vec3(9.8, 0, 0));
    walkTo(vec3(1, 0, -8));
    physics.hasFloor = false;
    while (game.session.attempt?.vitals.hearts.current === 3) run(STEP);
    physics.hasFloor = true;
    expect(position()).toMatchObject({ x: 4, y: 0, z: 4 });
    expect(game.types()).not.toContain('PlayerRespawned');
  });

  it('sem corações, cai, espera a animação e renasce à frente do checkpoint', async () => {
    const { touch, run, position, play, game, count } = await open();
    touch(SAVE);
    touch(SAVE);
    expect(count('CheckpointActivated')).toBe(1);
    expect(play.activeCheckpoint).toBe(SAVE);
    for (let i = 0; i < 3; i++) {
      touch(SPIKES);
      run(i < 2 ? 1.3 : 1);
    }
    expect(count('LifeLost')).toBe(1);
    expect(play.player.frameAt(1).pose.legs.state).toBe('dead');
    expect(count('PlayerRespawned')).toBe(0);
    run(1.2);
    expect(count('PlayerRespawned')).toBe(1);
    expect(position().x).toBeCloseTo(6.4);
    const { z } = position();
    run(0.5, FORWARD);
    expect(position().z).not.toBeCloseTo(z);
    expect(game.session.attempt?.vitals.hearts.isFull).toBe(true);
  });

  it('sem checkpoint, renasce no início', async () => {
    const { touch, walkTo, run, position } = await open();
    walkTo(vec3(6, 0, 6));
    for (let i = 0; i < 3; i++) {
      touch(SPIKES);
      run(1.3);
    }
    run(1);
    expect(position()).toMatchObject({ x: 0, z: 0 });
  });

  it('caído, não perde mais corações nem anda, mesmo voltando do vazio', async () => {
    const { touch, run, physics, position, play, count } = await open();
    for (let i = 0; i < 2; i++) {
      touch(SPIKES);
      run(1.3);
    }
    touch(SPIKES);
    physics.hasFloor = false;
    run(1.2);
    physics.hasFloor = true;
    run(0.2);
    expect(count('PlayerHurt')).toBe(3);
    const { x, z } = position();
    run(0.2, FORWARD);
    expect(position()).toMatchObject({ x, z });
    expect(play.player.frameAt(1).pose.legs.state).toBe('dead');
  });

  it('acabadas as vidas, não renasce', async () => {
    const { touch, run, count, game } = await open();
    for (let i = 0; i < 9; i++) {
      touch(SPIKES);
      run(i % 3 === 2 ? 2.2 : 1.3);
    }
    await game.settle();
    expect(count('GameOver')).toBe(1);
    expect(count('LevelFailed')).toBe(1);
    expect(count('PlayerRespawned')).toBe(2);
    expect(game.state.current).toBe('game_over');
  });
});

describe('Cenário', () => {
  it('move as plataformas pelo relógio da fase, com interpolação para a tela', async () => {
    const raft = entityId('raft');
    const path = { from: vec3(0, 0, 0), to: vec3(4, 0, 0), periodSeconds: 2 };
    const { run, physics, play } = await open(undefined, {
      platforms: [
        {
          id: raft,
          model: 'platform',
          position: path.from,
          size: vec3(4, 1, 4),
          path,
          collapses: false,
        },
      ],
    });
    run(1);
    expect(physics.platforms.get(raft)?.x).toBeCloseTo(4);
    expect(play.secondsAt(1) - play.secondsAt(0)).toBeCloseTo(STEP);
  });

  it('depois de descartada, a fase não reage mais a nada', async () => {
    const { play, touch, game } = await open();
    play.dispose();
    touch(SPIKES);
    game.session.update(game.session.attempt ?? expect.fail('sem partida'), {}, [
      { type: 'CheckpointActivated', checkpoint: { id: SAVE, position: vec3(0, 0, 0) } },
    ]);
    expect(play.activeCheckpoint).toBeNull();
  });
});

describe('Mecânicas dos mundos', () => {
  const REACH = { type: 'reach_portal' } as const;
  const { terrain } = testLayout({ id: 'forest-1', objective: REACH, targetSeconds: 60 });
  const zone = (surface: 'ice' | 'quicksand' | 'lava') => ({
    id: entityId(surface),
    surface,
    position: vec3(0, 0, 6),
    width: 4,
    depth: 4,
  });

  it('a rajada empurra depois do aviso; caído, ninguém é levado', async () => {
    const wind = { turnDegrees: 90, speed: 3, calmSeconds: 2, gustSeconds: 2 };
    const { run, position, game } = await open(REACH, { wind });
    run(2.9);
    expect(position().x).toBeCloseTo(0);
    expect(game.log).toContainEqual(
      expect.objectContaining({ type: 'WorldCue', cue: 'wind_warning' }),
    );
    run(1.5);
    expect(position().x).toBeGreaterThan(1);
  });

  it('areia movediça engole quem fica parado e o devolve ao último chão seguro', async () => {
    const { run, walkTo, position, count, game } = await open(REACH, {
      terrain: { ...terrain, zones: [zone('quicksand')] },
    });
    walkTo(vec3(4, 0, 2));
    walkTo(vec3(0, 0, 6));
    run(3);
    expect(count('PlayerHurt')).toBe(1);
    expect(game.session.attempt?.vitals.hearts.current).toBe(2);
    expect(position()).toEqual(vec3(4, 0, 2));
  });

  it('lava no chão queima ao primeiro toque', async () => {
    const { walkTo, position, count } = await open(REACH, {
      terrain: { ...terrain, zones: [zone('lava')] },
    });
    walkTo(vec3(4, 0, 2));
    walkTo(vec3(0, 0, 6));
    expect(count('PlayerHurt')).toBe(1);
    expect(position()).toEqual(vec3(4, 0, 2));
  });

  it('a lava que sobe alcança quem espera e recua para ele tentar de novo', async () => {
    const lava = { level: -4, rise: { to: 5, speed: 2, delaySeconds: 1 } };
    const { run, play, count, game } = await open(REACH, { lava });
    run(2.9);
    expect(count('PlayerHurt')).toBe(0);
    run(0.3);
    expect(count('PlayerHurt')).toBe(1);
    expect(play.world.lavaHeightAt(1)).toBeLessThan(-3);
    expect(game.log).toContainEqual(
      expect.objectContaining({ type: 'WorldCue', cue: 'lava_burn' }),
    );
  });

  it('a plataforma tocada some da física por 4 s', async () => {
    const id = entityId('slab');
    const { run, physics } = await open(REACH, {
      platforms: [
        {
          id,
          model: 'platform',
          position: vec3(0, 0, 0),
          size: vec3(4, 1, 4),
          path: null,
          collapses: true,
        },
      ],
    });
    run(0.7);
    expect(physics.hidden.has(id)).toBe(false);
    run(0.3);
    expect(physics.hidden.has(id)).toBe(true);
    run(4);
    expect(physics.hidden.has(id)).toBe(false);
  });

  it('a estalactite fere o jogador e também o rastejante, uma vez cada', async () => {
    const { run, count } = await open(REACH, {
      hazards: [{ id: entityId('icicle'), kind: 'icicle', position: vec3(0, 6, 0) }],
      enemies: [
        {
          id: entityId('crawler'),
          kind: 'crawler',
          position: vec3(0.9, 0, 0),
          patrolRadius: 0,
          appearsAt: null,
        },
      ],
      bounds: { min: vec3(-50, 0, -50), max: vec3(50, 20, 50) },
    });
    run(1.4);
    expect(count('PlayerHurt')).toBe(1);
    expect(count('EnemyHurt')).toBe(1);
  });

  it('o rastejante de uma onda só existe a partir do segundo dele', async () => {
    const { run, play, count } = await open(REACH, {
      enemies: [
        {
          id: entityId('wave'),
          kind: 'crawler',
          position: vec3(0, 0, 8),
          patrolRadius: 3,
          appearsAt: 2,
        },
      ],
    });
    const [crawler] = play.combat.crawlers;
    run(1.9);
    expect(crawler?.isAway).toBe(true);
    run(0.3);
    expect(count('WorldCue')).toBe(1);
    run(2);
    expect(crawler?.isAway).toBe(false);
    // Veio atrás do jogador, sem precisar vê-lo.
    expect(crawler?.state).not.toBe('patrol');
  });
});
