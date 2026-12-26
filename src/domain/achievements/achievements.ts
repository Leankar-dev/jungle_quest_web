import { type PlayerProgress } from '@domain/progress/PlayerProgress';
import { type LevelId, levelIdOf, WORLD_IDS } from '@domain/shared/ids';
import { ACHIEVEMENT_IDS, type AchievementId } from './AchievementId';

export interface Achievement {
  readonly id: AchievementId;
  readonly goal: number;
  /** Quanto já foi feito, na mesma unidade da meta. */
  readonly countOf: (progress: PlayerProgress) => number;
}

const levelDone = (id: AchievementId, level: LevelId): Achievement => ({
  id,
  goal: 1,
  countOf: (p) => (p.isCompleted(level) ? 1 : 0),
});

// `legend` fica por último: ela depende das outras e pode sair na mesma avaliação que a 11ª.
export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'first_steps', goal: 1, countOf: (p) => p.completedLevels },
  levelDone('forest_guardian', 'forest-boss'),
  levelDone('desert_walker', 'desert-boss'),
  levelDone('frost_breaker', 'ice-boss'),
  levelDone('fire_tamer', 'volcano-boss'),
  { id: 'star_hunter', goal: 30, countOf: (p) => p.totalStars },
  { id: 'constellation', goal: 60, countOf: (p) => p.totalStars },
  { id: 'untouchable', goal: 1, countOf: (p) => p.stats.flawlessCompletions },
  { id: 'speedrunner', goal: 10, countOf: (p) => p.masteryStars },
  { id: 'crawler_hunter', goal: 50, countOf: (p) => p.stats.enemiesDefeated },
  {
    id: 'treasure_seeker',
    goal: WORLD_IDS.length,
    countOf: (p) => WORLD_IDS.filter((world) => p.isCompleted(levelIdOf(world, 'special'))).length,
  },
  {
    id: 'legend',
    goal: ACHIEVEMENT_IDS.length - 1,
    countOf: (p) => ACHIEVEMENT_IDS.filter((id) => id !== 'legend' && p.hasAchievement(id)).length,
  },
];

export interface AchievementStatus {
  readonly id: AchievementId;
  readonly earned: boolean;
  /** Nunca passa da meta. */
  readonly current: number;
  readonly goal: number;
}

export const achievementStatuses = (progress: PlayerProgress): readonly AchievementStatus[] =>
  ACHIEVEMENTS.map(({ id, goal, countOf }) => ({
    id,
    goal,
    earned: progress.hasAchievement(id),
    current: Math.min(goal, countOf(progress)),
  }));

/** Só as conquistas que o progresso merece e ainda não tem. */
export function findNewAchievements(progress: PlayerProgress): readonly AchievementId[] {
  const earned: AchievementId[] = [];
  let current = progress;
  for (const { id, goal, countOf } of ACHIEVEMENTS) {
    if (current.hasAchievement(id) || countOf(current) < goal) continue;
    earned.push(id);
    current = current.grantAchievements([id]);
  }
  return earned;
}
