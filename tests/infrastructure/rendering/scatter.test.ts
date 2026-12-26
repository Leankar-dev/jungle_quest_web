import { describe, expect, it } from 'vitest';
import { scatter } from '@infrastructure/rendering/scene/scatter';
import { SeededRandom } from '@infrastructure/system/SeededRandom';

const area = { innerRadius: 5, outerRadius: 20 };

describe('Espalhar vegetação', () => {
  it('a mesma semente gera sempre o mesmo cenário', () => {
    const plant = (seed: number) => scatter({ count: 50, area, random: new SeededRandom(seed) });
    expect(plant(7)).toEqual(plant(7));
    expect(plant(7)).not.toEqual(plant(8));
  });

  it('respeita a área e os pontos proibidos', () => {
    const points = scatter({
      count: 200,
      area,
      random: new SeededRandom(1),
      keepOut: [{ x: 10, z: 0, radius: 4 }],
    });
    expect(points).toHaveLength(200);
    for (const { x, z } of points) {
      expect(Math.hypot(x, z)).toBeGreaterThanOrEqual(5);
      expect(Math.hypot(x, z)).toBeLessThanOrEqual(20);
      expect(Math.hypot(x - 10, z)).toBeGreaterThanOrEqual(4);
    }
  });

  it('área toda proibida não trava: devolve menos pontos', () => {
    const keepOut = [{ x: 0, z: 0, radius: 100 }];
    expect(scatter({ count: 10, area, random: new SeededRandom(1), keepOut })).toEqual([]);
  });
});

describe('Sorteio com semente', () => {
  it('fica entre 0 e 1 e se distribui', () => {
    const random = new SeededRandom(3);
    const values = Array.from({ length: 1000 }, () => random.next());
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThan(1);
    expect(values.reduce((a, b) => a + b) / 1000).toBeCloseTo(0.5, 1);
  });
});
