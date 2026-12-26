import { describe, expect, it } from 'vitest';
import { StartLevel } from '@application/use-cases/StartLevel';
import { PlayerProgress } from '@domain/progress/PlayerProgress';
import { entityId } from '@domain/shared/ids';
import { vec3 } from '@domain/shared/Vec3';
import { createTestGame } from '../../doubles/createTestGame';
import { complete } from '../../domain/progress/fixtures';

const fragment = (n: number) => ({ kind: 'fragment', id: entityId(`f${String(n)}`) }) as const;
const heart = { kind: 'heart', id: entityId('h') } as const;
const checkpoint = { id: entityId('c1'), position: vec3(4, 1, 0) };
const unlocked = complete(['forest-1', 'forest-2', 'forest-3'], 3);

describe('Iniciar fase', () => {
  it('carrega, começa com 3 corações e 3 vidas e anuncia', async () => {
    const game = createTestGame();
    await game.play('forest-1');
    expect(game.state.current).toBe('playing');
    expect(game.session.attempt?.vitals).toMatchObject({
      hearts: { current: 3 },
      lives: { count: 3 },
    });
    expect(game.log.at(-1)).toEqual({ type: 'LevelStarted', levelId: 'forest-1' });
  });

  it('a assistência escolhida vale para a tentativa que começa', async () => {
    const game = createTestGame();
    const assistance = { extraHearts: true, noTimeLimit: false, slowGame: false };
    game.state.moveTo('menu');
    game.state.moveTo('map');
    await new StartLevel(game, () => assistance).execute('forest-1');
    expect(game.session.attempt?.vitals.hearts).toMatchObject({ current: 5, max: 5 });
  });

  it('recusa fase bloqueada sem sair do mapa', async () => {
    const game = createTestGame();
    game.state.moveTo('menu');
    game.state.moveTo('map');
    expect(await game.startLevel.execute('forest-2')).toEqual({ ok: false, error: 'level_locked' });
    expect(game.state.current).toBe('map');
  });

  it('recusa começar fora do mapa', async () => {
    const result = await createTestGame().startLevel.execute('forest-1');
    expect(result).toEqual({ ok: false, error: 'invalid_transition' });
  });

  it('fase que não existe ou falha ao carregar devolve o jogador ao mapa', async () => {
    const game = createTestGame(complete(['forest-boss'], 1, unlocked));
    game.state.moveTo('menu');
    game.state.moveTo('map');
    const missing = await game.startLevel.execute('desert-1');
    expect(missing).toEqual({ ok: false, error: 'level_not_found' });
    expect(game.state.current).toBe('map');

    game.levels.crash = new Error('rede caiu');
    await expect(game.startLevel.execute('forest-1')).rejects.toThrow('rede caiu');
    expect(game.state.current).toBe('map');
  });

  it('o relógio só começa com o cenário pronto, e um cenário com falha devolve ao mapa', async () => {
    const game = createTestGame();
    game.scene.onPrepare = () => {
      expect(game.session.attempt).toBeNull();
      return Promise.resolve();
    };
    await game.play('forest-1');
    expect(game.scene.prepared.map(({ id }) => id)).toEqual(['forest-1']);

    const broken = createTestGame();
    broken.scene.crash = new Error('modelo não chegou');
    await expect(broken.play('forest-1')).rejects.toThrow('modelo não chegou');
    expect(broken.state.current).toBe('map');
    expect(broken.session.attempt).toBeNull();
  });
});

describe('Coletar', () => {
  it('fragmento conta uma vez só', async () => {
    const game = createTestGame();
    await game.play('forest-1');
    expect(game.collectItem.execute(fragment(1))).toBe(true);
    expect(game.collectItem.execute(fragment(1))).toBe(false);
    expect(game.log.filter((event) => event.type === 'FragmentCollected')).toEqual([
      { type: 'FragmentCollected', id: 'f1', collected: 1 },
    ]);
  });

  it('o 100º fragmento acumulado dá uma vida', async () => {
    const game = createTestGame(
      PlayerProgress.empty().recordAttempt({ fragments: 98, enemiesDefeated: 0 }),
    );
    await game.play('forest-1');
    game.collectItem.execute(fragment(1));
    expect(game.types()).not.toContain('LifeGained');
    game.collectItem.execute(fragment(2));
    expect(game.log.at(-1)).toEqual({ type: 'LifeGained', livesLeft: 4 });
  });

  it('coração não é consumido com a vida cheia', async () => {
    const game = createTestGame();
    await game.play('forest-1');
    expect(game.collectItem.execute(heart)).toBe(false);
    game.damagePlayer.execute({ source: 'hit' });
    expect(game.collectItem.execute(heart)).toBe(true);
    expect(game.session.attempt?.vitals.hearts.current).toBe(3);
  });

  it('a última chave abre o portal, e só então ele conclui a fase', async () => {
    const game = createTestGame(unlocked);
    await game.play('forest-2');
    game.collectItem.execute({ kind: 'key', id: entityId('k1') });
    game.reachGoal.execute('portal');
    expect(game.types()).not.toContain('PortalOpened');
    expect(game.state.current).toBe('playing');

    game.collectItem.execute({ kind: 'key', id: entityId('k2') });
    expect(game.types().slice(-2)).toEqual(['KeyCollected', 'PortalOpened']);
    game.reachGoal.execute('portal');
    expect(game.state.current).toBe('level_completed');
  });

  it('fora de uma fase nada é coletado', () => {
    expect(createTestGame().collectItem.execute(fragment(1))).toBe(false);
  });
});

describe('Dano, checkpoint e retorno', () => {
  it('dano registra os corações perdidos na fase', async () => {
    const game = createTestGame();
    await game.play('forest-1');
    game.damagePlayer.execute({ source: 'hit' });
    game.damagePlayer.execute({ source: 'hit' });
    expect(game.session.attempt?.run.heartsLost).toBe(1);
    game.clock.advance(1.2);
    game.damagePlayer.execute({ source: 'hit' });
    expect(game.session.attempt?.run.heartsLost).toBe(2);
  });

  it('checkpoint é anunciado só quando muda', async () => {
    const game = createTestGame();
    await game.play('forest-1');
    game.activateCheckpoint.execute(checkpoint);
    game.activateCheckpoint.execute(checkpoint);
    expect(game.types().filter((type) => type === 'CheckpointActivated')).toHaveLength(1);
  });

  it('sem corações, volta ao último checkpoint com uma vida a menos', async () => {
    const game = createTestGame();
    await game.play('forest-1');
    expect(game.respawnPlayer.execute()).toEqual({ ok: false, error: 'still_standing' });
    game.activateCheckpoint.execute(checkpoint);
    game.damagePlayer.execute({ source: 'hit', amount: 3 });
    expect(game.respawnPlayer.execute().ok).toBe(true);
    expect(game.log.at(-1)).toEqual({ type: 'PlayerRespawned', position: checkpoint.position });
    expect(game.session.attempt).toMatchObject({
      vitals: { hearts: { current: 3 }, lives: { count: 2 } },
      run: { livesLost: 1 },
    });
  });

  it('sem checkpoint, a posição é nula: volta ao início da fase', async () => {
    const game = createTestGame();
    await game.play('forest-1');
    game.damagePlayer.execute({ source: 'hit', amount: 3 });
    game.respawnPlayer.execute();
    expect(game.log.at(-1)).toEqual({ type: 'PlayerRespawned', position: null });
  });

  it('caído, o relógio da fase para e nada é coletado', async () => {
    const game = createTestGame();
    await game.play('forest-1');
    game.damagePlayer.execute({ source: 'hit', amount: 3 });
    game.clock.advance(2);
    expect(game.collectItem.execute(fragment(1))).toBe(false);
    expect(game.session.attempt?.run.elapsedSeconds).toBe(0);
  });

  it('renascer fora de uma fase é recusado', () => {
    expect(createTestGame().respawnPlayer.execute()).toEqual({ ok: false, error: 'no_attempt' });
  });
});

describe('Fim da fase', () => {
  it('derrotar todos os inimigos conclui', async () => {
    const game = createTestGame(unlocked);
    await game.play('forest-3');
    game.defeatEnemy.execute(entityId('e1'));
    game.defeatEnemy.execute(entityId('e1'));
    expect(game.log.at(-1)).toEqual({ type: 'EnemyCounted', id: 'e1', defeated: 1 });
    game.defeatEnemy.execute(entityId('e2'));
    await game.settle();
    expect(game.types()).toContain('LevelCompleted');
  });

  it('perder a última vida é fim de jogo, salva as estatísticas e permite recomeçar', async () => {
    const game = createTestGame();
    await game.play('forest-1');
    game.collectItem.execute(fragment(1));
    for (let life = 0; life < 3; life++) {
      game.damagePlayer.execute({ source: 'hit', amount: 3 });
      game.respawnPlayer.execute();
    }
    await game.settle();
    expect(game.state.current).toBe('game_over');
    expect(game.log.at(-1)).toEqual({
      type: 'LevelFailed',
      levelId: 'forest-1',
      reason: 'no_lives',
    });
    expect(game.repository.saves.at(-1)?.stats.fragments).toBe(1);
    await game.play('forest-1');
    expect(game.session.attempt?.vitals.lives.count).toBe(3);
  });

  it('o tempo do baú acaba e a fase é perdida', async () => {
    const game = createTestGame(unlocked);
    await game.play('forest-special');
    game.clock.advance(75);
    await game.settle();
    expect(game.log).toContainEqual({
      type: 'LevelFailed',
      levelId: 'forest-special',
      reason: 'time_up',
    });
  });

  it('abrir o baú conclui a fase especial', async () => {
    const game = createTestGame(unlocked);
    await game.play('forest-special');
    game.reachGoal.execute('chest');
    expect(game.state.current).toBe('level_completed');
  });

  it('com o fluxo desligado, cumprir o objetivo não encerra a fase', async () => {
    const game = createTestGame();
    await game.play('forest-1');
    game.disconnectFlow();
    game.reachGoal.execute('portal');
    expect(game.types().at(-1)).toBe('ObjectiveCompleted');
    expect(game.state.current).toBe('playing');
  });

  it('a vitória vale mesmo com um golpe fatal logo em seguida', async () => {
    const game = createTestGame(unlocked);
    await game.play('forest-boss');
    game.reachGoal.execute('boss');
    game.damagePlayer.execute({ source: 'hit', amount: 3 });
    await game.settle();
    expect(game.state.current).toBe('level_completed');
    expect(game.types()).not.toContain('PlayerHurt');
  });

  it('abandonar volta ao mapa, sem estrelas, mas guarda as estatísticas', async () => {
    const game = createTestGame();
    await game.play('forest-1');
    game.collectItem.execute(fragment(1));
    expect(await game.abandonLevel.execute()).toEqual({ ok: false, error: 'invalid_transition' });
    game.state.moveTo('paused');
    expect((await game.abandonLevel.execute()).ok).toBe(true);
    expect(game.state.current).toBe('map');
    expect(game.session.attempt).toBeNull();
    expect(game.session.progress.totalStars).toBe(0);
    expect(game.repository.saves.at(-1)?.stats.fragments).toBe(1);
  });

  it('concluir ou perder sem uma fase em andamento é recusado', async () => {
    const game = createTestGame();
    expect(await game.completeLevel.execute()).toEqual({ ok: false, error: 'level_not_completed' });
    expect(await game.failLevel.execute('no_lives')).toEqual({ ok: false, error: 'no_attempt' });
    await game.play('forest-1');
    expect(await game.completeLevel.execute()).toEqual({ ok: false, error: 'level_not_completed' });
  });
});

describe('Partida completa simulada', () => {
  it('20 fragmentos, 1 coração perdido e portal: 3 estrelas, first_steps e jogo salvo', async () => {
    const game = createTestGame();
    await game.play('forest-1');
    for (let i = 0; i < 20; i++) {
      game.collectItem.execute(fragment(i));
      game.clock.advance(2);
    }
    game.damagePlayer.execute({ source: 'hit' });
    game.reachGoal.execute('portal');
    await game.settle();

    expect(game.state.current).toBe('level_completed');
    expect(game.log.slice(-2)).toMatchObject([
      {
        type: 'LevelCompleted',
        starsGained: 3,
        result: { levelId: 'forest-1', seconds: 40, heartsLost: 1, stars: { count: 3 } },
      },
      { type: 'AchievementUnlocked', id: 'first_steps' },
    ]);

    const saved = game.repository.saves.at(-1);
    expect(game.repository.saves).toHaveLength(1);
    expect(saved?.starsOf('forest-1').count).toBe(3);
    expect(saved?.hasAchievement('first_steps')).toBe(true);
    expect(saved?.hasAchievement('untouchable')).toBe(false);
    expect(game.errors).toEqual([]);
  });

  it('se o salvamento falhar, a vitória continua valendo e o jogador é avisado', async () => {
    const game = createTestGame();
    game.repository.saveError = new Error('disco cheio');
    await game.play('forest-1');
    game.reachGoal.execute('portal');
    await game.settle();
    expect(game.types()).toEqual(expect.arrayContaining(['SaveFailed', 'LevelCompleted']));
    expect(game.session.progress.isCompleted('forest-1')).toBe(true);
  });
});

describe('Recomeçar pela pausa', () => {
  it('conta o que foi feito e abre uma tentativa nova, sem passar pelo mapa', async () => {
    const game = createTestGame();
    await game.play('forest-1');
    game.collectItem.execute({ kind: 'fragment', id: entityId('f1') });
    game.state.moveTo('paused');
    expect(await game.startLevel.execute('forest-1')).toEqual({ ok: true, value: undefined });
    expect(game.session.attempt?.run.fragments).toBe(0);
    expect(game.session.progress.stats.fragments).toBe(1);
    const states = game.log.flatMap((event) =>
      event.type === 'GameStateChanged' ? [event.to] : [],
    );
    expect(states.slice(-3)).toEqual(['paused', 'loading', 'playing']);
  });
});
