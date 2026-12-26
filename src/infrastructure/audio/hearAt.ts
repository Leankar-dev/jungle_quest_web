import { type Vec3 } from '@domain/shared/Vec3';

/** De onde se ouve: a câmera. */
export interface Listener {
  readonly position: Vec3;
  readonly target: Vec3;
}

/** Além disto, silêncio. */
const HEARING_DISTANCE = 28;
/** Até aqui, volume cheio: a câmera já fica a uns 5 m do jogador. */
const FULL_VOLUME_DISTANCE = 6;
const MAX_PAN = 0.7;

/** Volume (0 a 1) e lado (-1 esquerda, 1 direita) de um som no mundo. */
export function hearAt(
  { position, target }: Listener,
  source: Vec3,
): { readonly volume: number; readonly pan: number } {
  const [dx, dy, dz] = [source.x - position.x, source.y - position.y, source.z - position.z];
  const distance = Math.hypot(dx, dy, dz);
  const far = (distance - FULL_VOLUME_DISTANCE) / (HEARING_DISTANCE - FULL_VOLUME_DISTANCE);
  const volume = Math.min(1, Math.max(0, 1 - far)) ** 2;
  const [fx, fz] = [target.x - position.x, target.z - position.z];
  const flat = Math.hypot(fx, fz) * Math.hypot(dx, dz);
  // A direita de quem olha para (fx, fz) é (-fz, fx).
  const side = flat === 0 ? 0 : (dx * -fz + dz * fx) / flat;
  return { volume, pan: side * MAX_PAN };
}
