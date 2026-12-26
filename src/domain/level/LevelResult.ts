import { type Hearts } from '@domain/player/Hearts';
import { type LevelId } from '@domain/shared/ids';
import { err, ok, type Result } from '@domain/shared/Result';
import { type LevelRun } from './LevelRun';
import { rateStars } from './rateStars';
import { type StarRating } from './StarRating';

export interface LevelResult {
  readonly levelId: LevelId;
  readonly stars: StarRating;
  readonly seconds: number;
  readonly heartsLost: number;
  readonly fragments: number;
  readonly enemiesDefeated: number;
}

export function summarizeRun(
  run: LevelRun,
  hearts: Hearts,
): Result<LevelResult, 'level_not_completed'> {
  if (run.status !== 'completed') return err('level_not_completed');
  return ok({
    levelId: run.definition.id,
    stars: rateStars(run, hearts),
    seconds: run.elapsedSeconds,
    heartsLost: run.heartsLost,
    fragments: run.fragments,
    enemiesDefeated: run.enemiesDefeated,
  });
}
