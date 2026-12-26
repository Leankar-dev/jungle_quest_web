import { type WorldTheme } from './WorldTheme';

export const forestTheme: WorldTheme = {
  hdri: 'hdri/forest.hdr',
  environmentIntensity: 0.95,
  backgroundIntensity: 0.9,
  exposure: 1.12,
  sun: { color: 0xffe9c4, intensity: 4.2, azimuth: -118, minElevation: 38 },
  fog: { color: 0xaebf96, density: 0.013 },
  terrain: { ground: 'textures/forest/ground', rock: 'textures/forest/rock', tileMeters: 4 },
  wind: 0.05,
};
