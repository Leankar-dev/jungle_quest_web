import { describe, expect, it } from 'vitest';
import { PlayerProgress } from '@domain/progress/PlayerProgress';
import { isLevelUnlocked } from '@domain/progress/UnlockPolicy';
import { LEVEL_IDS, type LevelId, worldOf } from '@domain/shared/ids';
import { SeededRandom } from '@infrastructure/system/SeededRandom';
import { BossBot } from '../../doubles/BossBot';
import * as desert from '../../doubles/desertRoutes';
import * as forest from '../../doubles/forestRoutes';
import * as ice from '../../doubles/iceRoutes';
import { type Waypoint } from '../../doubles/LevelBot';
import { openLevel } from '../../doubles/openLevel';
import * as special from '../../doubles/specialRoutes';
import * as volcano from '../../doubles/volcanoRoutes';

/** Chefes e a fase de resistir não têm trajeto: o robô reage ao que acontece. */
const ROUTES: Readonly<Partial<Record<LevelId, readonly Waypoint[]>>> = {
  'forest-1': forest.FOREST_1,
  'forest-2': forest.FOREST_2,
  'forest-3': forest.FOREST_3,
  'forest-special': special.FOREST_SPECIAL,
  'desert-1': desert.DESERT_1,
  'desert-2': desert.DESERT_2,
  'desert-special': special.DESERT_SPECIAL,
  'ice-1': ice.ICE_1,
  'ice-2': ice.ICE_2,
  'ice-3': ice.ICE_3,
  'ice-special': special.ICE_SPECIAL,
  'volcano-1': volcano.VOLCANO_1,
  'volcano-2': volcano.VOLCANO_2,
  'volcano-3': volcano.VOLCANO_3,
  'volcano-special': special.VOLCANO_SPECIAL,
};
const LIMIT_SECONDS = 300;
const MAX_TRIES = 6;

/** Uma tentativa. Devolve o progresso salvo, tenha vencido ou não. */
async function attempt(id: LevelId, progress: PlayerProgress, seed: number) {
  const run = await openLevel(id, [], seed, { progress });
  const { game, play, bot, isOver } = run;
  const route = ROUTES[id];
  if (route) bot.follow(route, isOver);
  else if (play.boss) new BossBot(play, 1, new SeededRandom(seed)).run(isOver, LIMIT_SECONDS);
  else bot.survive(LIMIT_SECONDS, isOver);
  await game.settle();
  expect(game.errors, id).toEqual([]);
  run.dispose();
  return (await run.repository.load()).progress;
}

describe('Um robô joga a campanha', () => {
  it('conclui as 20 fases do zero, com a física real e só com o que ganhou no caminho', async () => {
    let progress = PlayerProgress.empty();
    expect(LEVEL_IDS).toHaveLength(20);
    for (const id of LEVEL_IDS) {
      // Faltou estrela para a especial? Como uma pessoa, joga de novo as fases deste mundo.
      const earlier = LEVEL_IDS.filter((other) => other !== id && worldOf(other) === worldOf(id));
      for (let seed = 2; !isLevelUnlocked(id, progress) && seed <= MAX_TRIES; seed++) {
        for (const other of earlier) {
          if (progress.isCompleted(other)) progress = await attempt(other, progress, seed);
        }
      }
      expect(isLevelUnlocked(id, progress), `${id} abriu`).toBe(true);
      for (let seed = 1; !progress.isCompleted(id) && seed <= MAX_TRIES; seed++) {
        progress = await attempt(id, progress, seed);
      }
      expect(progress.isCompleted(id), `${id} concluída`).toBe(true);
    }
    expect(progress.completedLevels).toBe(20);
  }, 120_000);
});
