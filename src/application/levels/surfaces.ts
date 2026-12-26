import { type Vec3 } from '@domain/shared/Vec3';
import { type Ground, type LevelLayout, type Platform, type SurfaceZone } from './LevelLayout';

/** Retângulo em que se pisa. `y` é a altura. */
export interface Surface {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
}

export const groundSurface = ({ position, width, depth }: Ground): Surface => ({
  ...position,
  width,
  depth,
});

export const zoneSurface = ({ position, width, depth }: SurfaceZone): Surface => ({
  ...position,
  width,
  depth,
});

export const platformSurface = ({ size }: Platform, position: Vec3): Surface => ({
  x: position.x,
  y: position.y,
  z: position.z,
  width: size.x,
  depth: size.z,
});

/** Chão que não sai do lugar nem desaba: onde vale pôr um checkpoint ou devolver quem caiu. */
export function firmSurfaces({ terrain, platforms }: LevelLayout): readonly Surface[] {
  return [
    ...terrain.grounds.map(groundSurface),
    ...platforms
      .filter(({ path, collapses }) => path === null && !collapses)
      .map((platform) => platformSurface(platform, platform.position)),
  ];
}

/** `margin` positiva exige distância da borda; negativa aceita um pouco para fora. */
export const covers = (surface: Surface, x: number, z: number, margin = 0): boolean =>
  Math.abs(x - surface.x) <= surface.width / 2 - margin &&
  Math.abs(z - surface.z) <= surface.depth / 2 - margin;

const HEIGHT_TOLERANCE = 0.15;

export const isOnFirmGround = (
  surfaces: readonly Surface[],
  { x, y, z }: Vec3,
  margin: number,
): boolean =>
  surfaces.some(
    (surface) => Math.abs(y - surface.y) <= HEIGHT_TOLERANCE && covers(surface, x, z, margin),
  );

/** Distância horizontal entre as bordas. Zero quando se encostam ou se sobrepõem. */
export function gapBetween(a: Surface, b: Surface): number {
  const gapX = Math.abs(a.x - b.x) - (a.width + b.width) / 2;
  const gapZ = Math.abs(a.z - b.z) - (a.depth + b.depth) / 2;
  return Math.hypot(Math.max(0, gapX), Math.max(0, gapZ));
}
