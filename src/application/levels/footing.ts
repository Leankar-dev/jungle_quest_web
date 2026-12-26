import { type Footing } from '@application/events/GameEvent';
import { type WorldId } from '@domain/shared/ids';
import { type Vec3 } from '@domain/shared/Vec3';
import { type LevelLayout } from './LevelLayout';
import { covers, groundSurface, rampHeight, zoneSurface } from './surfaces';

const GROUND_OF: Readonly<Record<WorldId, Footing>> = {
  forest: 'soil',
  desert: 'sand',
  ice: 'snow',
  volcano: 'stone',
};
const TOLERANCE = 0.3;
/** Na ladeira, a cápsula toca antes ou depois do meio do corpo. */
const RAMP_TOLERANCE = 0.6;

/** Responde "em que estou pisando?". Plataformas e muros são de pedra em todos os mundos. */
export function footingOf({
  terrain,
  world,
}: Pick<LevelLayout, 'terrain' | 'world'>): (position: Vec3) => Footing {
  const grounds = terrain.grounds.map(groundSurface);
  const icy = terrain.zones.filter(({ surface }) => surface === 'ice').map(zoneSurface);
  return ({ x, y, z }) => {
    const isOn = (surface: (typeof grounds)[number]) =>
      Math.abs(y - surface.y) <= TOLERANCE && covers(surface, x, z);
    if (icy.some(isOn)) return 'ice';
    for (const ramp of terrain.ramps) {
      const height = rampHeight(ramp, x, z);
      if (height !== null && Math.abs(y - height) <= RAMP_TOLERANCE) return 'ice';
    }
    return grounds.some(isOn) ? GROUND_OF[world] : 'stone';
  };
}
