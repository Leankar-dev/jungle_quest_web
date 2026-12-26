import { afterEach, describe, expect, it, vi } from 'vitest';
import { NO_INTENT, type PlayerIntent } from '@application/ports/InputPort';
import { type AttackKind, type BossConfig, BOSSES } from '@application/systems/boss/bossConfig';
import { AXE } from '@application/systems/combat/combatConfig';
import { BOSS_HEALTH } from '@domain/combat/Boss';
import { type WorldId } from '@domain/shared/ids';
import { vec3 } from '@domain/shared/Vec3';
import { SeededRandom } from '@infrastructure/system/SeededRandom';
import { BossBot } from '../../doubles/BossBot';
import { before, openLevel } from '../../doubles/openLevel';

vi.setConfig({ testTimeout: 30_000 });

const STEP = 1 / 60;
const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

async function enter(world: WorldId, config: Partial<BossConfig> = {}, seed = 1) {
  const id = `${world}-boss` as const;
  const run = await openLevel(id, before(id), seed, {
    bossConfig: { ...BOSSES[world], ...config },
  });
  cleanups.push(run.dispose);
  const { boss } = run.play;
  if (!boss) throw new Error('sem chefe');
  const count = (type: string) => run.game.types().filter((each) => each === type).length;
  const step = (intent: Partial<PlayerIntent> = {}, until: () => boolean, limit = 20) => {
    for (let time = 0; !until(); time += STEP) {
      if (time > limit) throw new Error(`não aconteceu; o chefe está em ${boss.brain.phase}`);
      run.play.update(STEP, { ...NO_INTENT, ...intent });
    }
  };
  const skipArrival = () => {
    step({ jump: true }, () => !boss.isArriving);
    step({}, () => run.play.player.motor.state.grounded);
  };
  const bot = (skill: number) => new BossBot(run.play, skill, new SeededRandom(seed * 7));
  return { ...run, boss, count, step, skipArrival, boxer: bot };
}

/** Quase sempre este golpe; o outro só existe porque nenhum chefe repete para sempre. */
const mostly = (kind: AttackKind, other: AttackKind): Pick<BossConfig, 'attacks'> => ({
  attacks: [
    { kind, weight: 1e6, minDistance: 0, maxDistance: 99 },
    { kind: other, weight: 1e-6, minDistance: 0, maxDistance: 99 },
  ],
});

describe('Apresentação', () => {
  it('o jogador só assiste, o relógio não anda, e um toque pula', async () => {
    const { boss, play, count, step, game } = await enter('forest');
    const start = play.player.motor.state.position;
    step({ move: { x: 0, y: 1 } }, () => play.secondsAt(1) > 1);
    expect(boss.isArriving).toBe(true);
    expect(play.player.motor.state.position.z).toBeCloseTo(start.z, 1);
    expect(game.session.attempt?.run.elapsedSeconds).toBe(0);
    expect(count('BossArrived')).toBe(1);
    step({ jump: true }, () => !boss.isArriving, 0.1);
    expect(count('BossFightStarted')).toBe(1);
  });

  it('sem pular, dura até 4 s', async () => {
    const { boss, play, step } = await enter('ice');
    step({}, () => !boss.isArriving);
    expect(play.secondsAt(1)).toBeLessThanOrEqual(4);
  });
});

describe('Todo golpe tem aviso e forma de evitar', () => {
  it.each([
    ['slam', 'throw', 'forest'],
    ['throw', 'slam', 'forest'],
    ['charge', 'throw', 'desert'],
  ] as const)('%s fere quem não reage e poupa quem reage', async (kind, other, world) => {
    const hurts = async (reacts: boolean) => {
      const { boss, count, skipArrival, boxer, play } = await enter(world, mostly(kind, other));
      skipArrival();
      play.player.respawn(vec3(0, 0, 8));
      const bot = boxer(1);
      // Quem não reage fica parado, na frente dele.
      const advance = () => {
        if (reacts) bot.update();
        else play.update(STEP, NO_INTENT);
        bot.seconds += reacts ? 0 : STEP;
      };
      let seen = 0;
      let last = '';
      while (seen < 2 && bot.seconds < 40) {
        advance();
        const { phase, attack } = boss.brain;
        if (phase === 'recovering' && last !== phase) seen++;
        if (phase === 'warning') expect(attack).toBe(kind);
        if (phase === 'stunned' && last !== phase) seen++;
        last = phase;
      }
      for (let i = 0; i < 90; i++) advance();
      return count('PlayerHurt');
    };
    expect(await hurts(false)).toBeGreaterThan(0);
    expect(await hurts(true)).toBe(0);
  });

  it('a marca no chão aparece antes de a pedra cair', async () => {
    const { boss, step, skipArrival } = await enter('forest', mostly('throw', 'slam'));
    skipArrival();
    step({}, () => boss.stones.items.some(({ state }) => state === 'flying'));
    const stone = boss.stones.items.find(({ state }) => state === 'flying');
    expect(stone?.secondsLeft).toBeGreaterThan(1);
    const { target } = stone ?? { target: vec3(0, 0, 0) };
    const landing = { ...target };
    step({}, () => stone?.state === 'idle');
    expect(
      Math.hypot((stone?.position.x ?? 0) - landing.x, (stone?.position.z ?? 0) - landing.z),
    ).toBeLessThan(1);
  });
});

describe('O que atordoa cada chefe', () => {
  it('Guardião Musgoso: a pancada prende os punhos', async () => {
    const { boss, step, skipArrival, count } = await enter('forest', mostly('slam', 'throw'));
    skipArrival();
    step({ jump: false }, () => boss.brain.phase === 'stunned');
    expect(count('BossStunned')).toBe(1);
  });

  it('Guardião Musgoso: a onda que acerta o jogador solta os punhos', async () => {
    const { boss, step, skipArrival, count, play } = await enter('forest', mostly('slam', 'throw'));
    skipArrival();
    step({}, () => boss.brain.phase === 'stunned');
    // Parado no caminho da onda, sem pular.
    play.player.respawn(boss.mover.ahead(5));
    step({}, () => count('PlayerHurt') > 0, 1.5);
    step({}, () => boss.brain.phase === 'walking', 0.1);
    expect(boss.brain.health).toBe(BOSS_HEALTH.forest);
  });

  it('Guardião Musgoso: de perto, sem pular, ele nem chega a ficar preso', async () => {
    const { boss, step, skipArrival, count, play } = await enter('forest', mostly('slam', 'throw'));
    skipArrival();
    step({}, () => boss.brain.phase === 'warning' && boss.brain.isAimLocked);
    play.player.respawn(boss.mover.ahead(1.7));
    step({}, () => boss.brain.phase === 'recovering', 2);
    expect(count('PlayerHurt')).toBe(1);
    expect(count('BossStunned')).toBe(0);
  });

  it.each(['forest', 'desert', 'ice', 'volcano'] as const)(
    '%s: avançar apertando ataque, sem desviar, não vence',
    async (world) => {
      const { boss, play, count, isOver, skipArrival } = await enter(world);
      skipArrival();
      for (let i = 0; i < 60 * 180 && !isOver(); i++) {
        const { x, z } = play.player.motor.state.position;
        const [dx, dz] = [boss.mover.position.x - x, boss.mover.position.z - z];
        const distance = Math.max(0.01, Math.hypot(dx, dz));
        const { yaw } = play.player.camera;
        const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
        const move = { x: (dx * cos - dz * sin) / distance, y: (-dx * sin - dz * cos) / distance };
        play.update(STEP, { ...NO_INTENT, move, attack: i % 8 === 0 });
      }
      expect(count('BossDefeated')).toBe(0);
    },
  );

  it('Colosso de Arenito: a investida contra um pilar, que quebra e volta', async () => {
    const { boss, boxer, skipArrival, play } = await enter('desert', mostly('charge', 'throw'));
    skipArrival();
    const bot = boxer(1);
    while (boss.brain.phase !== 'stunned' && bot.seconds < 60) bot.update();
    const broken = boss.mover.pillars.filter(({ isStanding }) => !isStanding);
    expect(boss.brain.phase).toBe('stunned');
    expect(broken).toHaveLength(1);
    // Longe do lugar, ele renasce.
    play.player.respawn(vec3(0, 0, 13));
    for (let i = 0; i < 60 * 25 && !broken[0]?.isStanding; i++) play.update(STEP, NO_INTENT);
    expect(broken[0]?.isStanding).toBe(true);
  });

  it('Colosso de Arenito: sem pilar no caminho, a investida só passa', async () => {
    const { boss, step, skipArrival, count, play } = await enter(
      'desert',
      mostly('charge', 'throw'),
    );
    skipArrival();
    // De frente para ele, no meio da arena.
    play.player.respawn(vec3(0, 0, 9));
    step({}, () => boss.brain.phase === 'recovering');
    expect(count('BossStunned')).toBe(0);
  });

  it('Titã Glacial: a estalactite que a pancada soltou', async () => {
    const { boss, boxer, skipArrival, game } = await enter('ice', mostly('slam', 'throw'));
    skipArrival();
    const bot = boxer(1);
    while (boss.brain.phase !== 'stunned' && bot.seconds < 60) bot.update();
    expect(boss.brain.phase).toBe('stunned');
    const cues = game.log.flatMap((event) => (event.type === 'WorldCue' ? [event.cue] : []));
    expect(cues.filter((cue) => cue === 'icicle_crack').length).toBeGreaterThanOrEqual(3);
  });

  it('Titã Glacial: passar embaixo de uma estalactite não a solta', async () => {
    const { play, step, skipArrival } = await enter('ice');
    skipArrival();
    const above = play.world.icicles[0]?.hazard.position ?? vec3(0, 0, 0);
    play.player.respawn(vec3(above.x, 0, above.z));
    step({}, () => play.secondsAt(1) > 2.5);
    expect(play.world.icicles[0]?.phase).toBe('hanging');
  });

  it('Senhor do Magma: a pedra rebatida; atacar cedo demais não adianta', async () => {
    const timed = async (lead: number) => {
      const { boss, play, step, skipArrival } = await enter('volcano', mostly('throw', 'slam'));
      skipArrival();
      const stone = () => boss.stones.items.find(({ state }) => state !== 'idle');
      step({}, () => stone() !== undefined);
      for (let i = 0; i < 180 && stone(); i++) {
        const left = stone()?.secondsLeft ?? 0;
        play.update(STEP, { ...NO_INTENT, attack: left < lead && left > lead - 0.05 });
      }
      return boss.brain.phase;
    };
    expect(await timed(0.4)).toBe('stunned');
    expect(await timed(1.2)).not.toBe('stunned');
  });

  it('a pedra dos outros chefes não volta', async () => {
    const { boss } = await enter('forest');
    expect(boss.returnsStones).toBe(false);
  });
});

describe('Onde e quando o dano vale', () => {
  it('fora do atordoamento, o machado ricocheteia', async () => {
    const { boss, play, step, skipArrival, count, game } = await enter('forest', {
      restSeconds: [30, 30],
    });
    skipArrival();
    play.player.respawn(boss.mover.ahead(1.7));
    step({ attack: true, move: { x: 0, y: 1 } }, () => count('BossHitBlocked') > 0, 4);
    expect(boss.brain.health).toBe(6);
    expect(game.log).toContainEqual(
      expect.objectContaining({ type: 'CombatCue', cue: 'boss_blocked' }),
    );
  });

  it('atordoado, só o peito: pelas costas, ricocheteia', async () => {
    const { boss, play, step, skipArrival, count } = await enter('forest', mostly('slam', 'throw'));
    skipArrival();
    step({}, () => boss.brain.phase === 'stunned');
    const { x, z } = boss.mover.position;
    const { facing } = boss.mover;
    // De costas para ele, a câmera olha para onde ele olha.
    play.player.respawn(
      vec3(x - Math.sin(facing) * 1.7, 0, z - Math.cos(facing) * 1.7),
      facing + Math.PI,
    );
    step({ attack: true }, () => count('BossHitBlocked') > 0, 2);
    expect(count('BossHurt')).toBe(0);
  });
});

describe('Segunda metade da luta', () => {
  it.each(['forest', 'desert', 'ice', 'volcano'] as const)(
    '%s: ruge e muda a arena, uma vez só',
    async (world) => {
      const run = await enter(world);
      const { boxer, count, play, isOver } = run;
      const lavaBefore = play.world.lavaHeightAt(1) ?? 0;
      const floorBefore = play.player.motor.surface;
      boxer(1).run(isOver, 300);
      expect(count('BossEnraged')).toBe(1);
      const changed = {
        forest: () => play.combat.crawlers.filter(({ hasEmerged }) => hasEmerged).length === 2,
        desert: () => play.world.stormStrength === 1,
        ice: () => play.world.frost === 1 && play.player.motor.surface !== floorBefore,
        volcano: () => (play.world.lavaHeightAt(1) ?? 0) > lavaBefore + 1,
      };
      expect(changed[world]()).toBe(true);
    },
  );
});

describe('Fim da luta', () => {
  /** Leva a luta até o último golpe, com o jogador no último coração. */
  async function lastBlow() {
    const run = await enter('forest', mostly('slam', 'throw'));
    const { boss, game, boxer, isOver } = run;
    run.skipArrival();
    const bot = boxer(1);
    while (!(boss.brain.health === 1 && boss.brain.phase === 'stunned') && !isOver()) bot.update();
    while ((game.session.attempt?.vitals.hearts.current ?? 0) > 1) {
      game.damagePlayer.execute({ source: 'hit' });
      game.clock.advance(1.3);
    }
    /** Uma onda que nasce sob os pés dele: fere neste mesmo passo. */
    const doom = () => {
      boss.wave.start(run.play.player.motor.state.position);
    };
    return { ...run, bot, doom };
  }

  it('morrer no mesmo passo em que o chefe cai é vitória', async () => {
    const { game, play, bot, doom, isOver, count } = await lastBlow();
    for (let i = 0; i < 400 && !isOver(); i++) {
      const seconds = play.player.attack?.seconds ?? 0;
      if (seconds >= AXE.activeFrom && seconds <= AXE.activeTo) doom();
      bot.update();
    }
    await game.settle();
    expect(count('BossDefeated')).toBe(1);
    expect(count('LifeLost')).toBe(0);
    expect(game.state.current).toBe('level_completed');
  });

  it('a mesma onda, sem o golpe, derruba', async () => {
    const { play, doom, count } = await lastBlow();
    // Os primeiros passos ainda são a pausa do golpe anterior.
    for (let i = 0; i < 10; i++) {
      doom();
      play.update(STEP, NO_INTENT);
    }
    expect(count('LifeLost')).toBe(1);
  });

  it('a vitória é salva na hora; a cena e o portal vêm depois', async () => {
    const { game, play, boxer, isOver } = await enter('forest');
    boxer(1).run(isOver, 300);
    await game.settle();
    expect(game.types()).toContain('LevelCompleted');
    expect(play.isEnding).toBe(true);
    expect(play.isPortalOpen).toBe(false);
    for (let i = 0; i < 60 * 6; i++) play.update(STEP, NO_INTENT);
    expect(play.isPortalOpen).toBe(true);
    expect(play.isEnding).toBe(false);
  });

  it('quem perde uma vida volta para a mesma luta, sem ver a apresentação de novo', async () => {
    const { boss, game, play, count, step } = await enter('forest');
    step({ jump: true }, () => !boss.isArriving);
    boss.brain.stun();
    boss.brain.hit();
    for (let i = 0; i < 3; i++) {
      game.damagePlayer.execute({ source: 'hit' });
      game.clock.advance(1.3);
    }
    expect(count('LifeLost')).toBe(1);
    for (let i = 0; i < 60 * 3; i++) play.update(STEP, NO_INTENT);
    expect(count('PlayerRespawned')).toBe(1);
    expect(boss.brain.health).toBe(5);
    expect(count('BossArrived')).toBe(1);
  });
});

describe('A arena nunca trava', () => {
  it.each(['desert', 'ice', 'volcano', 'forest'] as const)(
    '%s: em 5 minutos sem bater, sempre volta a dar para atordoar',
    async (world) => {
      const { boss, play, boxer } = await enter(world);
      const bot = boxer(1);
      // Não bate: só importa se a abertura sempre volta.
      bot.pacifist = true;
      let last = '';
      let since = 0;
      let longest = 0;
      let stuns = 0;
      while (bot.seconds < 300) {
        bot.update();
        since += STEP;
        const { phase } = boss.brain;
        if (phase === 'stunned' && last !== phase) {
          stuns++;
          longest = Math.max(longest, since);
          since = 0;
        }
        last = phase;
      }
      expect(play.boss?.brain.health).toBe(BOSS_HEALTH[world]);
      expect(stuns).toBeGreaterThan(10);
      expect(Math.max(longest, since)).toBeLessThan(45);
    },
  );
});

describe('Um quinto chefe, só com configuração', () => {
  it('investida do deserto com as estalactites do gelo: a máquina é a mesma', async () => {
    const { boxer, isOver, count, game } = await enter('ice', {
      attacks: [
        { kind: 'charge', weight: 1, minDistance: 0, maxDistance: 99 },
        { kind: 'slam', weight: 2, minDistance: 0, maxDistance: 99 },
      ],
      enrage: 'sandstorm',
    });
    boxer(1).run(isOver, 400);
    await game.settle();
    expect(count('BossDefeated')).toBe(1);
    expect(game.errors).toEqual([]);
  });
});
