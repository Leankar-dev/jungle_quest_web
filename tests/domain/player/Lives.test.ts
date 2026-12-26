import { describe, expect, it } from 'vitest';
import { Lives, livesEarnedByFragments } from '@domain/player/Lives';

describe('Vidas', () => {
  it('cada tentativa de fase começa com 3 vidas', () => {
    expect(Lives.initial().count).toBe(3);
  });

  it('perder uma vida deixa 2', () => {
    expect(Lives.initial().lose().count).toBe(2);
  });

  it('nunca fica abaixo de zero', () => {
    expect(Lives.of(0).lose()).toMatchObject({ count: 0, isEmpty: true });
  });

  it('ganhar uma vida soma 1', () => {
    expect(Lives.initial().gain().count).toBe(4);
  });

  it('o máximo é 9 vidas', () => {
    expect(Lives.of(9).gain().count).toBe(9);
    expect(() => Lives.of(10)).toThrow(RangeError);
  });
});

describe('Vida extra por fragmentos', () => {
  it.each([
    [98, 99, 0],
    [99, 100, 1],
    [100, 101, 0],
    [90, 210, 2],
  ])('de %i para %i fragmentos rende %i vida(s)', (before, after, earned) => {
    expect(livesEarnedByFragments(before, after)).toBe(earned);
  });
});
