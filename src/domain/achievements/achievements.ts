import { type PlayerProgress } from '@domain/progress/PlayerProgress';
import { levelIdOf, WORLD_IDS } from '@domain/shared/ids';
import { ACHIEVEMENT_IDS, type AchievementId } from './AchievementId';

export interface Achievement {
  readonly id: AchievementId;
  readonly isEarned: (progress: PlayerProgress) => boolean;
}

// `legend` fica por último: ela depende das outras e pode sair na mesma avaliação que a 11ª.
export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'first_steps', isEarned: (p) => p.completedLevels >= 1 },
  { id: 'forest_guardian', isEarned: (p) => p.isCompleted('forest-boss') },
  { id: 'desert_walker', isEarned: (p) => p.isCompleted('desert-boss') },
  { id: 'frost_breaker', isEarned: (p) => p.isCompleted('ice-boss') },
  { id: 'fire_tamer', isEarned: (p) => p.isCompleted('volcano-boss') },
  { id: 'star_hunter', isEarned: (p) => p.totalStars >= 30 },
  { id: 'constellation', isEarned: (p) => p.totalStars >= 60 },
  { id: 'untouchable', isEarned: (p) => p.stats.flawlessCompletions >= 1 },
  { id: 'speedrunner', isEarned: (p) => p.masteryStars >= 10 },
  { id: 'crawler_hunter', isEarned: (p) => p.stats.enemiesDefeated >= 50 },
  {
    id: 'treasure_seeker',
    isEarned: (p) => WORLD_IDS.every((world) => p.isCompleted(levelIdOf(world, 'special'))),
  },
  {
    id: 'legend',
    isEarned: (p) => ACHIEVEMENT_IDS.every((id) => id === 'legend' || p.hasAchievement(id)),
  },
];

/** Só as conquistas que o progresso merece e ainda não tem. */
export function findNewAchievements(progress: PlayerProgress): readonly AchievementId[] {
  const earned: AchievementId[] = [];
  let current = progress;
  for (const { id, isEarned } of ACHIEVEMENTS) {
    if (current.hasAchievement(id) || !isEarned(current)) continue;
    earned.push(id);
    current = current.grantAchievements([id]);
  }
  return earned;
}
