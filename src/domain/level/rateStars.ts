import { type Hearts } from '@domain/player/Hearts';
import { FRAGMENTS_PER_LEVEL } from './LevelDefinition';
import { type LevelRun } from './LevelRun';
import { StarRating } from './StarRating';

export const MAX_HEARTS_LOST_TO_BOSS = 1;

export function rateStars(run: LevelRun, hearts: Hearts): StarRating {
  if (run.status !== 'completed') return StarRating.NONE;
  const { objective, targetSeconds } = run.definition;

  const exploration =
    objective.type === 'defeat_boss'
      ? run.heartsLost <= MAX_HEARTS_LOST_TO_BOSS
      : run.fragments >= FRAGMENTS_PER_LEVEL;

  // Sobrevivência tem duração fixa, então o tempo não mede habilidade ali. Renascer enche os
  // corações: por isso também é preciso não ter perdido vida.
  const mastery =
    objective.type === 'survive'
      ? hearts.isFull && run.livesLost === 0
      : run.elapsedSeconds <= targetSeconds;

  return new StarRating(true, exploration, mastery);
}
