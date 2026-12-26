import { type AchievementId } from '@domain/achievements/AchievementId';
import { type LevelResult } from '@domain/level/LevelResult';
import { StarRating } from '@domain/level/StarRating';
import { type LevelId } from '@domain/shared/ids';

export interface LevelBest {
  readonly stars: StarRating;
  readonly seconds: number;
}

export interface ProgressStats {
  readonly fragments: number;
  readonly enemiesDefeated: number;
  readonly flawlessCompletions: number;
}

export interface ProgressData {
  readonly levels: ReadonlyMap<LevelId, LevelBest>;
  readonly stats: ProgressStats;
  readonly achievements: ReadonlySet<AchievementId>;
}

export type AttemptStats = Pick<LevelResult, 'fragments' | 'enemiesDefeated'>;

export class PlayerProgress {
  constructor(readonly data: ProgressData) {}

  static empty(): PlayerProgress {
    return new PlayerProgress({
      levels: new Map(),
      stats: { fragments: 0, enemiesDefeated: 0, flawlessCompletions: 0 },
      achievements: new Set(),
    });
  }

  get stats(): ProgressStats {
    return this.data.stats;
  }

  get totalStars(): number {
    return this.sumLevels((best) => best.stars.count);
  }

  get masteryStars(): number {
    return this.sumLevels((best) => (best.stars.mastery ? 1 : 0));
  }

  get completedLevels(): number {
    return this.data.levels.size;
  }

  bestOf(id: LevelId): LevelBest | undefined {
    return this.data.levels.get(id);
  }

  starsOf(id: LevelId): StarRating {
    return this.bestOf(id)?.stars ?? StarRating.NONE;
  }

  isCompleted(id: LevelId): boolean {
    return this.starsOf(id).completion;
  }

  hasAchievement(id: AchievementId): boolean {
    return this.data.achievements.has(id);
  }

  /** Tentativa encerrada sem concluir a fase: só as estatísticas contam. */
  recordAttempt(attempt: AttemptStats): PlayerProgress {
    const { stats } = this.data;
    return this.with({
      stats: {
        ...stats,
        fragments: stats.fragments + attempt.fragments,
        enemiesDefeated: stats.enemiesDefeated + attempt.enemiesDefeated,
      },
    });
  }

  recordCompletion(result: LevelResult): PlayerProgress {
    const previous = this.bestOf(result.levelId);
    const best: LevelBest = {
      stars: this.starsOf(result.levelId).merge(result.stars),
      seconds: Math.min(previous?.seconds ?? Infinity, result.seconds),
    };
    const counted = this.recordAttempt(result);
    const flawless = result.heartsLost === 0 ? 1 : 0;
    return counted.with({
      levels: new Map(this.data.levels).set(result.levelId, best),
      stats: {
        ...counted.stats,
        flawlessCompletions: counted.stats.flawlessCompletions + flawless,
      },
    });
  }

  grantAchievements(ids: Iterable<AchievementId>): PlayerProgress {
    return this.with({ achievements: new Set([...this.data.achievements, ...ids]) });
  }

  private sumLevels(valueOf: (best: LevelBest) => number): number {
    return [...this.data.levels.values()].reduce((total, best) => total + valueOf(best), 0);
  }

  private with(change: Partial<ProgressData>): PlayerProgress {
    return new PlayerProgress({ ...this.data, ...change });
  }
}
