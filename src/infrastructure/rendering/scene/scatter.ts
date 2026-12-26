import { type RandomSource } from '@application/ports/RandomSource';

export interface GroundPoint {
  readonly x: number;
  readonly z: number;
}

export interface ScatterOptions {
  readonly count: number;
  /** Anel ao redor da origem, em metros. */
  readonly area: { readonly innerRadius: number; readonly outerRadius: number };
  readonly random: RandomSource;
  readonly keepOut?: readonly (GroundPoint & { readonly radius: number })[];
}

const MAX_TRIES_PER_POINT = 30;

export function scatter({ count, area, random, keepOut = [] }: ScatterOptions): GroundPoint[] {
  const { innerRadius, outerRadius } = area;
  const points: GroundPoint[] = [];
  for (let tries = 0; points.length < count && tries < count * MAX_TRIES_PER_POINT; tries++) {
    const angle = random.next() * Math.PI * 2;
    // A raiz quadrada distribui por área; sem ela, os pontos se amontoariam no centro.
    const radius = Math.sqrt(
      innerRadius ** 2 + random.next() * (outerRadius ** 2 - innerRadius ** 2),
    );
    const point = { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius };
    const blocked = keepOut.some(
      (zone) => Math.hypot(point.x - zone.x, point.z - zone.z) < zone.radius,
    );
    if (!blocked) points.push(point);
  }
  return points;
}
