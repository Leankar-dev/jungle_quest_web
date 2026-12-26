import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { Hearts } from '@domain/player/Hearts';

describe('Corações', () => {
  it('a vida começa com 3 corações', () => {
    expect(Hearts.full()).toMatchObject({ current: 3, max: 3, isFull: true, isEmpty: false });
  });

  it('dano de 1 tira um coração', () => {
    expect(Hearts.full().damage(1).current).toBe(2);
  });

  it('dano maior que a vida para em zero', () => {
    expect(Hearts.full().damage(99)).toMatchObject({ current: 0, isEmpty: true });
  });

  it('cura devolve um coração', () => {
    expect(Hearts.full().damage(2).heal(1).current).toBe(2);
  });

  it('cura com corações cheios não passa do máximo', () => {
    expect(Hearts.full().heal(1).current).toBe(3);
  });

  it('o valor original não muda ao receber dano', () => {
    const before = Hearts.full();
    before.damage(1);
    expect(before.current).toBe(3);
  });

  it.each([-1, 0.5, Number.NaN])('recusa a quantidade inválida %s', (amount) => {
    expect(() => Hearts.full().damage(amount)).toThrow(RangeError);
    expect(() => Hearts.full().heal(amount)).toThrow(RangeError);
  });

  it('propriedade: os corações ficam sempre entre 0 e o máximo', () => {
    const action = fc.record({ heal: fc.boolean(), amount: fc.nat(10) });
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10 }), fc.array(action), (max, actions) => {
        let hearts = Hearts.full(max);
        for (const { heal, amount } of actions) {
          hearts = heal ? hearts.heal(amount) : hearts.damage(amount);
          expect(hearts.current).toBeGreaterThanOrEqual(0);
          expect(hearts.current).toBeLessThanOrEqual(max);
        }
      }),
    );
  });
});
