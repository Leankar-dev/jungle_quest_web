import { assertCount } from '@domain/shared/assert';

export const MAX_HEARTS = 3;

/** Objeto de valor: cada operação devolve um novo `Hearts`, sempre entre 0 e o máximo. */
export class Hearts {
  private constructor(
    readonly current: number,
    readonly max: number,
  ) {}

  static full(max = MAX_HEARTS): Hearts {
    assertCount(max, 'Máximo de corações', 1);
    return new Hearts(max, max);
  }

  get isEmpty(): boolean {
    return this.current === 0;
  }

  get isFull(): boolean {
    return this.current === this.max;
  }

  damage(amount: number): Hearts {
    assertCount(amount, 'Dano');
    return new Hearts(Math.max(0, this.current - amount), this.max);
  }

  heal(amount: number): Hearts {
    assertCount(amount, 'Cura');
    return new Hearts(Math.min(this.max, this.current + amount), this.max);
  }

  refill(): Hearts {
    return Hearts.full(this.max);
  }
}
