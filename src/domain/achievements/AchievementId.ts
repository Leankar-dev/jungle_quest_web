/** Os IDs são os nomes dos arquivos em assets/ui/achievements/. */
export const ACHIEVEMENT_IDS = [
  'first_steps',
  'forest_guardian',
  'desert_walker',
  'frost_breaker',
  'fire_tamer',
  'star_hunter',
  'constellation',
  'untouchable',
  'speedrunner',
  'crawler_hunter',
  'treasure_seeker',
  'legend',
] as const;

export type AchievementId = (typeof ACHIEVEMENT_IDS)[number];
