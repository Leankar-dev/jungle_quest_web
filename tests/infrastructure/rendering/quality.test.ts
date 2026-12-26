import { describe, expect, it } from 'vitest';
import { chooseQuality, QUALITY } from '@infrastructure/rendering/quality';

const desktop = { cores: 16, memoryGb: 8, touch: false, gpu: 'NVIDIA GeForce RTX 3060' };

describe('Escolha do nível de qualidade', () => {
  it('computador com placa dedicada começa no alto', () => {
    expect(chooseQuality(desktop)).toBe('high');
  });

  it.each(['Intel(R) Iris(R) Xe Graphics', 'AMD Radeon(TM) Graphics', 'Intel(R) UHD Graphics'])(
    'vídeo integrado (%s) começa no médio',
    (gpu) => {
      expect(chooseQuality({ ...desktop, gpu })).toBe('medium');
    },
  );

  it('placa desconhecida não arrisca o alto', () => {
    expect(chooseQuality({ ...desktop, gpu: null })).toBe('medium');
  });

  it.each([
    ['celular', { touch: true }],
    ['poucos núcleos', { cores: 2 }],
    ['pouca memória', { memoryGb: 2 }],
    ['sem placa de vídeo', { gpu: 'Google SwiftShader' }],
  ])('%s começa no baixo', (_name, change) => {
    expect(chooseQuality({ ...desktop, ...change })).toBe('low');
  });

  it('cada nível custa mais que o anterior', () => {
    const { low, medium, high } = QUALITY;
    for (const key of ['maxPixelRatio', 'shadowMapSize', 'vegetationDensity'] as const) {
      expect(low[key]).toBeLessThan(medium[key]);
      expect(medium[key]).toBeLessThan(high[key]);
    }
  });
});
