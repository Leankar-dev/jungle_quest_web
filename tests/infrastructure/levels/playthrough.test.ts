import { afterEach, describe, expect, it, vi } from 'vitest';
import { type LevelLayout } from '@application/levels/LevelLayout';
import { FIXED_STEP_SECONDS } from '@application/loop/GameLoop';
import { LevelPlay } from '@application/systems/LevelPlay';
import { PlayerProgress } from '@domain/progress/PlayerProgress';
import { StarRating } from '@domain/level/StarRating';
import { LEVEL_IDS, type LevelId } from '@domain/shared/ids';
import { buildColliders } from '@infrastructure/levels/buildColliders';
import { JsonLevelRepository } from '@infrastructure/levels/JsonLevelRepository';
import { RapierPhysics } from '@infrastructure/physics/RapierPhysics';
import { SeededRandom } from '@infrastructure/system/SeededRandom';
import { createTestGame } from '../../doubles/createTestGame';
import { FakeProgressRepository } from '../../doubles/FakeProgressRepository';
import { DESERT_1, DESERT_2 } from '../../doubles/desertRoutes';
import { ICE_1, ICE_2, ICE_3 } from '../../doubles/iceRoutes';
import { VOLCANO_1, VOLCANO_2, VOLCANO_3 } from '../../doubles/volcanoRoutes';
import { FOREST_1, FOREST_2, FOREST_3 } from '../../doubles/forestRoutes';
import { LevelBot, type Waypoint } from '../../doubles/LevelBot';

// Cada teste joga até dois minutos de fase com a física real; em um computador ocupado, passa de 5 s.
vi.setConfig({ testTimeout: 30_000 });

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

/** Tudo o que vem antes desta fase na campanha, já concluído. */
const before = (id: LevelId): LevelId[] => LEVEL_IDS.slice(0, LEVEL_IDS.indexOf(id));

/** Segue a rota até o fim da fase e confere o que vale para todas. */
async function complete(id: LevelId, route: readonly Waypoint[], seed = 1) {
  const run = await open(id, before(id), seed);
  run.bot.follow(route, run.isOver);
  await run.game.settle();
  const count = (type: string) => run.game.types().filter((each) => each === type).length;
  expect(run.game.errors).toEqual([]);
  expect(run.game.state.current).toBe('level_completed');
  const { progress } = await run.repository.load();
  return { ...run, count, stars: progress.bestOf(id)?.stars.count };
}

describe('Fases do deserto, jogadas do início ao fim', () => {
  it('desert-1: atravessa areia movediça e vento com 3 estrelas', async () => {
    expect((await complete('desert-1', DESERT_1)).stars).toBe(3);
  });

  it.each([1, 2])('desert-2: as quatro alas dão as quatro chaves (sorteio %i)', async (seed) => {
    const { count } = await complete('desert-2', DESERT_2, seed);
    expect(count('KeyCollected')).toBe(4);
  });

  it.each([1, 2, 3])('desert-3: resiste 90 s às ondas (sorteio %i)', async (seed) => {
    const { game, play, bot, isOver } = await open('desert-3', before('desert-3'), seed);
    bot.survive(120, isOver);
    await game.settle();
    expect(game.errors).toEqual([]);
    expect(game.state.current).toBe('level_completed');
    // Uma onda de cada vez: todos saíram do chão, e não estavam lá no começo.
    expect(play.combat.crawlers.every((crawler) => (crawler.appearsAt ?? 0) >= 5)).toBe(true);
    expect(
      game.log.filter((e) => e.type === 'WorldCue' && e.cue === 'crawler_emerge'),
    ).toHaveLength(play.combat.crawlers.length);
  });
});

describe('Fases do gelo, jogadas do início ao fim', () => {
  it.each([1, 2])('ice-1: atravessa o lago dentro da meta (sorteio %i)', async (seed) => {
    const { bot } = await complete('ice-1', ICE_1, seed);
    expect(bot.seconds).toBeLessThan(120);
  });

  it.each([1, 2])('ice-2: quem não para passa pelas estalactites (sorteio %i)', async (seed) => {
    const { count, game } = await complete('ice-2', ICE_2, seed);
    expect(count('KeyCollected')).toBe(4);
    const shattered = game.log.filter((e) => e.type === 'WorldCue' && e.cue === 'icicle_shatter');
    expect(shattered.length).toBeGreaterThan(3);
  });

  it.each([
    ['axe', 1],
    ['axe', 3],
    ['stomp', 2],
  ] as const)('ice-3: vence os 10 rastejantes na nevasca (%s, sorteio %i)', async (style, seed) => {
    const { game, bot, isOver } = await open('ice-3', before('ice-3'), seed);
    bot.style = style;
    bot.follow(ICE_3, isOver);
    await game.settle();
    expect(game.errors).toEqual([]);
    expect(game.types().filter((type) => type === 'EnemyDefeated')).toHaveLength(10);
    expect(game.state.current).toBe('level_completed');
  });
});

describe('Fases do vulcão, jogadas do início ao fim', () => {
  it('volcano-1: passa pelas lajes que desabam, dentro da meta', async () => {
    const { bot, game } = await complete('volcano-1', VOLCANO_1);
    expect(bot.seconds).toBeLessThan(130);
    const fallen = game.log.filter((e) => e.type === 'WorldCue' && e.cue === 'platform_fall');
    expect(fallen.length).toBeGreaterThan(3);
  });

  it.each([1, 2])('volcano-2: as cinco chaves abrem o portal (sorteio %i)', async (seed) => {
    const { count } = await complete('volcano-2', VOLCANO_2, seed);
    expect(count('KeyCollected')).toBe(5);
  });

  it('volcano-3: quem sobe sem errar pega tudo e nem encosta na lava', async () => {
    const { stars, count } = await complete('volcano-3', VOLCANO_3);
    expect(stars).toBe(3);
    expect(count('PlayerHurt')).toBe(0);
  });

  it('volcano-3: perdoa quem leva o dobro do tempo e cai uma vez', async () => {
    const { game, play, bot, isOver } = await open('volcano-3', before('volcano-3'));
    // Os quatro patamares firmes da espiral, onde alguém pararia para respirar.
    const rests = [5, 10, 15, 20, VOLCANO_3.length - 1];
    rests.forEach((rest, i) => {
      bot.follow(VOLCANO_3.slice((rests[i - 1] ?? -1) + 1, rest + 1), isOver);
      if (isOver()) return;
      bot.wait(7.5);
      if (i !== 1) return;
      play.player.respawn({ x: 0, y: -20, z: 25 }, 0);
      bot.wait(1);
    });
    await game.settle();
    expect(bot.seconds).toBeGreaterThan(58);
    expect(game.types().filter((type) => type === 'PlayerHurt')).toHaveLength(1);
    expect(game.state.current).toBe('level_completed');
  });

  it('volcano-3: quem fica parado é alcançado', async () => {
    const { game, bot } = await open('volcano-3', before('volcano-3'));
    bot.wait(25);
    expect(game.types()).toContain('PlayerHurt');
  });
});
