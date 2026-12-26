import { type Vec3, vec3 } from '@domain/shared/Vec3';
import { lerp } from './smoothing';

export interface PlatformPath {
  readonly from: Vec3;
  readonly to: Vec3;
  /** Tempo de ida e volta. */
  readonly periodSeconds: number;
}

/** Vai e volta. O cosseno freia nas pontas, então a plataforma não dá trancos. */
export function platformPosition({ from, to, periodSeconds }: PlatformPath, seconds: number): Vec3 {
  const fraction = (1 - Math.cos((seconds / periodSeconds) * Math.PI * 2)) / 2;
  return vec3(
    lerp(from.x, to.x, fraction),
    lerp(from.y, to.y, fraction),
    lerp(from.z, to.z, fraction),
  );
}
