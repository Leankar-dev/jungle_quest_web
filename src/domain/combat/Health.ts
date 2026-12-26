import { assertCount } from '@domain/shared/assert';

export class Health {
  private constructor(
    readonly current: number,
    readonly max: number,
  ) {}

  static full(max: number): Health {
    assertCount(max, 'Vida máxima', 1);
    return new Health(max, max);
  }

  get isDepleted(): boolean {
    return this.current === 0;
  }

  get isHalfOrLess(): boolean {
    return this.current <= this.max / 2;
  }

  damage(amount: number): Health {
    assertCount(amount, 'Dano');
    return new Health(Math.max(0, this.current - amount), this.max);
  }
}
