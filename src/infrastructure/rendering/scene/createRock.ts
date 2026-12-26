import { type BoxGeometry, type Vector3 } from 'three';
import { type Vec3 } from '@domain/shared/Vec3';
import { createBoxGeometry } from './createBox';

const SEGMENT_METERS = 0.9;
/** Quanto a superfície ondula. Pequeno: o colisor continua sendo a caixa. */
const ROUGHNESS = 0.28;
/** Na textura, a pedra bruta é maior que a alvenaria. */
const SCALE = 2;

/** Bloco de pedra bruta: a caixa do colisor com a superfície ondulada. */
export function createRockGeometry(size: Vec3, tileMeters: number, center: Vector3): BoxGeometry {
  const geometry = createBoxGeometry(size, tileMeters * SCALE, SEGMENT_METERS);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    // Só depende do lugar no mundo: duas faces vizinhas se movem juntas e não abrem fresta.
    const [wx, wy, wz] = [x + center.x, y + center.y, z + center.z];
    position.setXYZ(
      i,
      x + Math.sin(wy * 1.7 + wz * 1.1) * ROUGHNESS,
      y + (Math.sin(wx * 1.3 + wz * 0.9) + Math.sin(wx * 0.6 - wz * 1.9)) * ROUGHNESS * 0.6,
      z + Math.sin(wx * 1.5 - wy * 1.3) * ROUGHNESS,
    );
  }
  geometry.computeVertexNormals();
  return geometry;
}
