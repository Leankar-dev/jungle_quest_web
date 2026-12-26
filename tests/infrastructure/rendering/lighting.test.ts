import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { findSunDirection } from '@infrastructure/rendering/lighting/findSunDirection';
import { snapToShadowGrid } from '@infrastructure/rendering/lighting/snapToShadowGrid';

/** Céu escuro de 64 × 32 com um ponto claro. */
function skyWithSunAt(column: number, row: number) {
  const [width, height] = [64, 32];
  const light = (index: number) => (index === row * width + column ? 500 : 0.1);
  return { width, height, luminanceAt: light };
}

describe('Direção do sol a partir do HDRI', () => {
  it('ponto claro no alto da imagem fica no alto do céu', () => {
    expect(findSunDirection(skyWithSunAt(10, 0)).y).toBeGreaterThan(0.99);
  });

  it('no centro da imagem, o sol está no horizonte, em +X', () => {
    const sun = findSunDirection(skyWithSunAt(32, 16));
    expect(sun.x).toBeGreaterThan(0.99);
    expect(Math.abs(sun.y)).toBeLessThan(0.1);
  });

  it('a três quartos da largura, está em +Z', () => {
    expect(findSunDirection(skyWithSunAt(48, 16)).z).toBeGreaterThan(0.99);
  });
});

describe('Grade da sombra', () => {
  const rotation = new Quaternion().setFromUnitVectors(
    new Vector3(0, 0, 1),
    new Vector3(1, 2, 1).normalize(),
  );
  const snap = (x: number) => snapToShadowGrid(new Vector3(x, 0, 0), rotation, 0.1);

  it('o alvo anda em saltos do tamanho de um ponto da sombra, então ela não treme', () => {
    const steps = new Set(
      Array.from({ length: 100 }, (_, i) =>
        snap(i * 0.001)
          .toArray()
          .join(),
      ),
    );
    expect(steps.size).toBeLessThanOrEqual(4);
  });

  it('nunca se afasta mais que um ponto do jogador', () => {
    for (let x = 0; x < 5; x += 0.037) {
      expect(snap(x).distanceTo(new Vector3(x, 0, 0))).toBeLessThan(0.1);
    }
  });
});
