import { afterEach, describe, expect, it, vi } from 'vitest';
import { type LevelLayout } from '@application/levels/LevelLayout';
import { FIXED_STEP_SECONDS } from '@application/loop/GameLoop';
import { LevelPlay } from '@application/systems/LevelPlay';
import { PlayerProgress } from '@domain/progress/PlayerProgress';
import { StarRating } from '@domain/level/StarRating';
import { type LevelId } from '@domain/shared/ids';
import { buildColliders } from '@infrastructure/levels/buildColliders';
import { JsonLevelRepository } from '@infrastructure/levels/JsonLevelRepository';
import { RapierPhysics } from '@infrastructure/physics/RapierPhysics';
import { SeededRandom } from '@infrastructure/system/SeededRandom';
import { createTestGame } from '../../doubles/createTestGame';
import { FakeProgressRepository } from '../../doubles/FakeProgressRepository';
import { FOREST_1, FOREST_2, FOREST_3 } from '../../doubles/forestRoutes';
import { LevelBot } from '../../doubles/LevelBot';

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

async function loadLayout(id: LevelId): Promise<LevelLayout> {
  const invalid = vi.fn();
  const level = await new JsonLevelRepository(invalid).get(id);
  if (!level.ok) throw new Error(`${level.error}: ${JSON.stringify(invalid.mock.calls)}`);
  return level.value;
}

/** Fase real, física real e casos de uso reais; só tela e salvamento são dublês. */
async function open(id: LevelId, completed: readonly LevelId[] = [], seed = 1) {
  const layout = await loadLayout(id);
  const done = new StarRating(true, false, false);
  const progress = new PlayerProgress({
    ...PlayerProgress.empty().data,
    levels: new Map(completed.map((level) => [level, { stars: done, seconds: 100 }])),
  });
  const repository = new FakeProgressRepository(progress);
  const game = createTestGame(progress, repository, [layout]);
  const physics = await RapierPhysics.create();
  buildColliders(physics, layout);
  physics.step(FIXED_STEP_SECONDS);
  const play = new LevelPlay({
    layout,
    physics,
    events: game.events,
    clock: game.clock,
    actions: game,
    session: game.session,
    random: new SeededRandom(seed),
  });
  cleanups.push(() => {
    play.dispose();
    physics.dispose();
  });
  await game.play(id);
  const bot = new LevelBot(layout, play, (listener) => game.events.on('PlayerRespawned', listener));
  const isOver = () => game.session.attempt === null;
  return { game, repository, play, isOver, bot };
}

describe('Fases da floresta, jogadas do início ao fim', () => {
  it('forest-1: chega ao portal com todos os fragmentos, dentro da meta, e salva 3 estrelas', async () => {
    const { game, repository, bot, isOver } = await open('forest-1');
    bot.follow(FOREST_1, isOver);
    await game.settle();
    expect(game.errors).toEqual([]);
    expect(game.types()).not.toContain('PlayerHurt');
    expect(game.types().filter((type) => type === 'CheckpointActivated')).toHaveLength(2);
    expect(game.state.current).toBe('level_completed');
    expect(game.types()).toContain('LevelCompleted');
    const { progress } = await repository.load();
    expect(progress.bestOf('forest-1')?.stars.count).toBe(3);
  });

  it('forest-2: o portal só abre com a terceira chave', async () => {
    const { game, bot, play, isOver } = await open('forest-2', ['forest-1']);
    expect(play.isPortalOpen).toBe(false);
    bot.follow(FOREST_2, isOver);
    await game.settle();
    expect(game.types().filter((type) => type === 'KeyCollected')).toHaveLength(3);
    expect(game.types().indexOf('PortalOpened')).toBeGreaterThan(
      game.types().lastIndexOf('KeyCollected'),
    );
    expect(game.types()).not.toContain('PlayerHurt');
    expect(game.state.current).toBe('level_completed');
  });

  it('forest-2: com o portal apagado, atravessá-lo não termina a fase', async () => {
    const { game, bot, isOver } = await open('forest-2', ['forest-1']);
    bot.follow(
      [-15, -20, -27].map((z) => ({ x: 0, z })),
      isOver,
    );
    bot.wait(1);
    expect(game.state.current).toBe('playing');
    expect(game.types()).not.toContain('ObjectiveCompleted');
  });

  it.each([
    ['axe', 1],
    ['axe', 2],
    ['stomp', 3],
    ['stomp', 4],
  ] as const)('forest-3: vence os 8 rastejantes (%s, sorteio %i)', async (style, seed) => {
    const { game, bot, isOver } = await open('forest-3', ['forest-1', 'forest-2'], seed);
    bot.style = style;
    bot.follow(FOREST_3, isOver);
    await game.settle();
    expect(game.errors).toEqual([]);
    expect(game.types().filter((type) => type === 'EnemyDefeated')).toHaveLength(8);
    // Dois golpes cada um, nem mais nem menos.
    const hits = game.log.filter((event) => event.type === 'EnemyHurt');
    expect(hits).toHaveLength(16);
    if (style === 'stomp') expect(hits.every(({ source }) => source === 'stomp')).toBe(true);
    expect(game.types()).not.toContain('GameOver');
    expect(game.state.current).toBe('level_completed');
  });
});
