import { describe, expect, it } from 'vitest';
import { seamlessLoop } from '@infrastructure/audio/seamlessLoop';

describe('seamlessLoop', () => {
  it('a última amostra continua na primeira, sem degrau', () => {
    // Rampa de 0 a 1: emendada como está, saltaria de 1 para 0.
    const samples = Float32Array.from({ length: 1000 }, (_, i) => i / 1000);
    const loop = seamlessLoop(samples, 200);
    expect(loop).toHaveLength(800);
    expect(Math.abs((loop[0] ?? 0) - (loop[799] ?? 0))).toBeLessThan(0.01);
  });

  it('não dissolve mais que a metade', () => {
    expect(seamlessLoop(new Float32Array(10), 9)).toHaveLength(5);
  });
});
