import { describe, expect, it } from 'vitest';
import { Health } from '@domain/combat/Health';

describe('Vida de inimigo', () => {
  it('começa cheia e diminui com o dano', () => {
    expect(Health.full(6).damage(2)).toMatchObject({ current: 4, max: 6, isDepleted: false });
  });

  it('dano maior que a vida para em zero', () => {
    expect(Health.full(2).damage(5)).toMatchObject({ current: 0, isDepleted: true });
  });

  it('sabe quando chegou à metade', () => {
    expect(Health.full(6).damage(2).isHalfOrLess).toBe(false);
    expect(Health.full(6).damage(3).isHalfOrLess).toBe(true);
  });

  it('recusa vida máxima inválida', () => {
    expect(() => Health.full(0)).toThrow(RangeError);
  });
});
