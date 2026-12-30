import { describe, expect, it } from 'vitest';
import { fitWithin } from '@infrastructure/rendering/assets/threeAssets';
import { chooseQuality, maxTextureSize, QUALITY } from '@infrastructure/rendering/quality';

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

describe('Tamanho das texturas', () => {
  it('só o aparelho com pouca memória recebe as reduzidas', () => {
    expect(maxTextureSize(desktop)).toBeNull();
    expect(maxTextureSize({ ...desktop, memoryGb: null })).toBeNull();
    // O iPhone não informa a memória: o toque é a única pista.
    expect(maxTextureSize({ ...desktop, memoryGb: null, touch: true })).toBe(512);
    expect(maxTextureSize({ ...desktop, memoryGb: 2 })).toBe(512);
  });

  it('reduzir mantém a proporção e nunca aumenta', () => {
    expect(fitWithin({ width: 2048, height: 1024 }, 512)).toEqual({ width: 512, height: 256 });
    expect(fitWithin({ width: 512, height: 512 }, 512)).toBeNull();
    expect(fitWithin({ width: 256, height: 64 }, 512)).toBeNull();
  });
});
