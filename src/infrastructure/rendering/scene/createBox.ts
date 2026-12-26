import { BoxGeometry } from 'three';
import { type Vec3 } from '@domain/shared/Vec3';

/** Caixa com a textura em tamanho real: em um bloco comprido ela se repete em vez de esticar. */
export function createBoxGeometry({ x, y, z }: Vec3, tileMeters: number): BoxGeometry {
  const geometry = new BoxGeometry(x, y, z);
  const uv = geometry.getAttribute('uv');
  // Ordem das faces no Three.js: ±X, ±Y, ±Z, com 4 vértices cada.
  const faces = [
    [z, y],
    [z, y],
    [x, z],
    [x, z],
    [x, y],
    [x, y],
  ] as const;
  faces.forEach(([width, height], face) => {
    for (let i = face * 4; i < face * 4 + 4; i++) {
      uv.setXY(i, (uv.getX(i) * width) / tileMeters, (uv.getY(i) * height) / tileMeters);
    }
  });
  return geometry;
}
