import { describe, expect, it } from 'vitest';
import { type Scatter } from '@application/levels/LevelLayout';
import { entityId } from '@domain/shared/ids';
import { vec3 } from '@domain/shared/Vec3';
import { colliderOf, placeDecoration } from '@infrastructure/levels/placeDecoration';
import { testLayout } from '../../doubles/testLayout';

const scatter: Scatter = {
  model: 'fern',
  on: 'ground',
  center: { x: 0, z: 0 },
  width: 40,
  depth: 40,
  density: 10,
  seed: 5,
  scale: [1, 2],
  clump: 3,
};
const layoutWith = (change: Partial<Scatter>) =>
  testLayout(
    { id: 'forest-1', objective: { type: 'reach_portal' }, targetSeconds: 60 },
    {
      collectibles: [{ id: entityId('key'), kind: 'key', position: vec3(4, 1, 4) }],
      decoration: { props: [], scatter: [{ ...scatter, ...change }] },
    },
  );

describe('Decoração espalhada', () => {
  it('a mesma semente dá sempre as mesmas plantas; outra semente, outras', () => {
    expect(placeDecoration(layoutWith({}))).toEqual(placeDecoration(layoutWith({})));
    expect(placeDecoration(layoutWith({}))).not.toEqual(placeDecoration(layoutWith({ seed: 6 })));
  });

  it('planta só em cima do chão e longe do que importa', () => {
    const plants = placeDecoration(layoutWith({}));
    expect(plants.length).toBeGreaterThan(50);
    for (const { x, z, scale } of plants) {
      expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThanOrEqual(10);
      expect(Math.hypot(x - 4, z - 4)).toBeGreaterThan(1);
      expect(scale).toBeGreaterThanOrEqual(1);
      expect(scale).toBeLessThanOrEqual(2);
    }
  });

  it('não planta sobre lava, gelo ou areia movediça: pareceria um apoio', () => {
    const layout = layoutWith({ clump: 0 });
    const id = entityId('pool');
    const zone = { id, surface: 'lava', position: vec3(-4, 0, -4), width: 6, depth: 6 } as const;
    const plants = placeDecoration({ ...layout, terrain: { ...layout.terrain, zones: [zone] } });
    expect(plants.length).toBeGreaterThan(20);
    for (const { x, z } of plants) {
      expect(Math.max(Math.abs(x + 4), Math.abs(z + 4))).toBeGreaterThan(3);
    }
  });

  it('no vale, não atravessa os blocos de chão', () => {
    for (const { x, y, z } of placeDecoration(layoutWith({ on: 'valley', clump: 0 }))) {
      expect(Math.max(Math.abs(x), Math.abs(z))).toBeGreaterThan(10);
      expect(y).toBeLessThan(-8);
    }
  });

  it('o colisor acompanha o tronco quando a árvore gira e cresce', () => {
    const layout = testLayout(
      { id: 'forest-1', objective: { type: 'reach_portal' }, targetSeconds: 60 },
      {
        decoration: {
          props: [{ model: 'tree', position: vec3(5, 0, 5), turnDegrees: 180, scale: 2 }],
          scatter: [],
        },
      },
    );
    const [tree] = placeDecoration(layout);
    if (!tree) throw new Error('sem árvore');
    // Na escala 1, o tronco fica 0,85 m para -Z; girado meia-volta e dobrado, 1,7 m para +Z.
    expect(colliderOf(tree)?.z).toBeCloseTo(6.7);
    expect(colliderOf(tree)?.radius).toBeCloseTo(0.72);
  });

  it('samambaia não barra o caminho', () => {
    const [fern] = placeDecoration(layoutWith({}));
    expect(fern && colliderOf(fern)).toBeNull();
  });
});
