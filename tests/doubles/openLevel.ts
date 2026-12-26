import { type LevelLayout } from '@application/levels/LevelLayout';
import { FIXED_STEP_SECONDS } from '@application/loop/GameLoop';
import { type BossConfig } from '@application/systems/boss/bossConfig';
import { LevelPlay } from '@application/systems/LevelPlay';
import { StarRating } from '@domain/level/StarRating';
import { PlayerProgress } from '@domain/progress/PlayerProgress';
import { LEVEL_IDS, type LevelId } from '@domain/shared/ids';
import { buildColliders } from '@infrastructure/levels/buildColliders';
import { JsonLevelRepository } from '@infrastructure/levels/JsonLevelRepository';
import { RapierPhysics } from '@infrastructure/physics/RapierPhysics';
import { SeededRandom } from '@infrastructure/system/SeededRandom';
import { createTestGame } from './createTestGame';
import { FakeProgressRepository } from './FakeProgressRepository';
import { LevelBot } from './LevelBot';

export async function loadLayout(id: LevelId): Promise<LevelLayout> {
  const problems: unknown[] = [];
  const level = await new JsonLevelRepository((_id, issues) => problems.push(issues)).get(id);
  if (!level.ok) throw new Error(`${level.error}: ${JSON.stringify(problems)}`);
  return level.value;
}

/** Tudo o que vem antes desta fase na campanha. */
export const before = (id: LevelId): LevelId[] => LEVEL_IDS.slice(0, LEVEL_IDS.indexOf(id));

/** Duas estrelas por fase: as especiais pedem seis das nove do mundo. */
const DONE = new StarRating(true, true, false);

export const progressWith = (completed: readonly LevelId[]): PlayerProgress =>
  new PlayerProgress({
    ...PlayerProgress.empty().data,
    levels: new Map(completed.map((level) => [level, { stars: DONE, seconds: 100 }])),
  });

interface OpenOptions {
  readonly progress?: PlayerProgress;
  readonly bossConfig?: BossConfig;
}

/** Fase real, física real e casos de uso reais; só tela e salvamento são dublês. */
export async function openLevel(
  id: LevelId,
  completed: readonly LevelId[] = [],
  seed = 1,
  { progress = progressWith(completed), bossConfig }: OpenOptions = {},
) {
  const layout = await loadLayout(id);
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
    ...(bossConfig ? { bossConfig } : {}),
  });
  await game.play(id);
  const bot = new LevelBot(layout, play, (listener) => game.events.on('PlayerRespawned', listener));
  return {
    game,
    repository,
    play,
    bot,
    isOver: () => game.session.attempt === null,
    dispose: () => {
      play.dispose();
      physics.dispose();
    },
  };
}
