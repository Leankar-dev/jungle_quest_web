import { type Ramp } from '@application/levels/LevelLayout';
import { vec3, type Vec3 } from '@domain/shared/Vec3';

const RAMP_THICKNESS = 2;

export interface TiltedBox {
  readonly size: Vec3;
  /** O centro da caixa. */
  readonly position: Vec3;
  /** Giro em torno de X, em radianos. */
  readonly tilt: number;
}

/** A caixa inclinada de uma ladeira: a mesma para a física e para o desenho. */
export function rampBox({ top, bottom, width }: Ramp): TiltedBox {
  // Sempre de Z menor para maior: ao contrário, a caixa ficaria de cabeça para baixo.
  const [near, far] = top.z < bottom.z ? [top, bottom] : [bottom, top];
  const [run, rise] = [far.z - near.z, far.y - near.y];
  const tilt = Math.atan2(-rise, run);
  // O centro fica meia espessura abaixo da face, na direção perpendicular a ela.
  const half = RAMP_THICKNESS / 2;
  return {
    size: vec3(width, RAMP_THICKNESS, Math.hypot(run, rise)),
    position: vec3(
      top.x,
      (top.y + bottom.y) / 2 - Math.cos(tilt) * half,
      (top.z + bottom.z) / 2 - Math.sin(tilt) * half,
    ),
    tilt,
  };
}
