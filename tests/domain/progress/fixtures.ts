import { type LevelResult } from '@domain/level/LevelResult';
import { StarRating } from '@domain/level/StarRating';
import { PlayerProgress } from '@domain/progress/PlayerProgress';
import { type LevelId } from '@domain/shared/ids';

/** 1 = só Conclusão; 2 = + Exploração; 3 = todas. */
export const stars = (count: 1 | 2 | 3) => new StarRating(true, count >= 2, count === 3);

export const result = (levelId: LevelId, over: Partial<LevelResult> = {}): LevelResult => ({
  levelId,
  stars: stars(1),
  seconds: 100,
  heartsLost: 1,
  fragments: 0,
  enemiesDefeated: 0,
  ...over,
});

export const complete = (
  levels: readonly LevelId[],
  count: 1 | 2 | 3 = 1,
  from = PlayerProgress.empty(),
) =>
  levels.reduce(
    (progress, id) => progress.recordCompletion(result(id, { stars: stars(count) })),
    from,
  );
