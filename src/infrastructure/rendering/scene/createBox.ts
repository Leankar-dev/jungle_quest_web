import { BoxGeometry } from 'three';
import { type Vec3 } from '@domain/shared/Vec3';

/** Caixa com a textura em tamanho real: em um bloco comprido ela se repete em vez de esticar. */
export function createBoxGeometry(
  size: Vec3,
  tileMeters: number,
  segmentMeters = Infinity,
): BoxGeometry {
  const { x, y, z } = size;
  const cuts = (length: number): number => Math.max(1, Math.round(length / segmentMeters));
  const geometry = new BoxGeometry(x, y, z, cuts(x), cuts(y), cuts(z));
  const uv = geometry.getAttribute('uv');
  const normal = geometry.getAttribute('normal');
  for (let i = 0; i < uv.count; i++) {
    // A direção da face diz quais medidas ela tem.
    const width = Math.abs(normal.getX(i)) > 0.5 ? z : x;
    const height = Math.abs(normal.getY(i)) > 0.5 ? z : y;
    uv.setXY(i, (uv.getX(i) * width) / tileMeters, (uv.getY(i) * height) / tileMeters);
  }
  return geometry;
}
