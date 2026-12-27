import { describe, expect, it } from 'vitest';
import { readGamepads } from '@infrastructure/input/readGamepads';

describe('Controles do navegador', () => {
  it('sem a função, é como não ter nenhum ligado', () => {
    expect(readGamepads({})).toEqual([]);
  });

  it('com ela, devolve os ligados', () => {
    expect(readGamepads({ getGamepads: () => [null] })).toEqual([null]);
  });
});
