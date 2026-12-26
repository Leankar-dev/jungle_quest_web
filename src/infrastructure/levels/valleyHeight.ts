import { type LevelLayout } from '@application/levels/LevelLayout';

/** Distância, a partir da área da fase, em que os morros chegam à altura máxima. */
const HILL_DISTANCE = 26;

export type HeightAt = (x: number, z: number) => number;

/** Fundo do vale, quase plano sob a fase, e morros que a cercam. */
export function valleyHeight({ bounds, terrain }: LevelLayout): HeightAt {
  const { valley, hills, seed } = terrain;
  return (x, z) => {
    const outX = Math.max(0, bounds.min.x - x, x - bounds.max.x);
    const outZ = Math.max(0, bounds.min.z - z, z - bounds.max.z);
    const t = Math.min(1, Math.hypot(outX, outZ) / HILL_DISTANCE);
    const rise = t * t * (3 - 2 * t);
    const waves =
      Math.sin(x * 0.13 + seed) * Math.cos(z * 0.11 - seed * 0.7) +
      Math.sin(x * 0.29 - seed * 1.3) * Math.sin(z * 0.23 + seed) * 0.4;
    return valley + waves * (0.5 + rise * 2.6) + rise * hills;
  };
}
