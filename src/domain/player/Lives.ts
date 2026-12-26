import { assertCount } from '@domain/shared/assert';

export const INITIAL_LIVES = 3;
export const MAX_LIVES = 9;
export const FRAGMENTS_PER_EXTRA_LIFE = 100;

export class Lives {
  private constructor(readonly count: number) {}

  static initial(): Lives {
    return new Lives(INITIAL_LIVES);
  }

  static of(count: number): Lives {
    assertCount(count, 'Vidas');
    if (count > MAX_LIVES) throw new RangeError(`O máximo é ${String(MAX_LIVES)} vidas`);
    return new Lives(count);
  }

  get isEmpty(): boolean {
    return this.count === 0;
  }

  lose(): Lives {
    return new Lives(Math.max(0, this.count - 1));
  }

  gain(): Lives {
    return new Lives(Math.min(MAX_LIVES, this.count + 1));
  }
}

/** Compara o total acumulado antes e depois da coleta: cada centena cruzada vale uma vida. */
export function livesEarnedByFragments(totalBefore: number, totalAfter: number): number {
  const hundreds = (total: number) => Math.floor(total / FRAGMENTS_PER_EXTRA_LIFE);
  return hundreds(totalAfter) - hundreds(totalBefore);
}
