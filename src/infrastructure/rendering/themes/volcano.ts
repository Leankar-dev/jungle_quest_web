import { type WorldTheme } from './WorldTheme';

export const volcanoTheme: WorldTheme = {
  hdri: 'hdri/volcano.hdr',
  environmentIntensity: 0.5,
  backgroundIntensity: 0.2,
  exposure: 1.1,
  sun: { color: 0xffc7a0, intensity: 1.9, azimuth: 60, minElevation: 40 },
  fog: { color: 0x33191a, density: 0.008 },
  terrain: { ground: 'textures/volcano/ground', rock: 'textures/volcano/rock', tileMeters: 4 },
  wind: 0,
  weather: [
    {
      texture: 'ember',
      count: 300,
      size: 0.09,
      color: [3.2, 1, 0.25],
      opacity: 0.9,
      velocity: [0.3, 0.9, 0.1],
      sway: 0.7,
      windResponse: 1,
      glows: true,
    },
    {
      texture: 'smoke',
      count: 26,
      size: 5.5,
      color: [0.2, 0.13, 0.12],
      opacity: 0.12,
      velocity: [0.6, 0.5, 0.2],
      sway: 0.5,
      windResponse: 1,
      glows: false,
    },
  ],
  snow: 0,
  heat: 1,
  water: 0x201414,
  energy: [3.2, 0.8, 0.2],
  // Azul destoa do fogo em volta.
  warning: { light: '#5ad8ff', spark: [0.5, 2, 3.2] },
};
