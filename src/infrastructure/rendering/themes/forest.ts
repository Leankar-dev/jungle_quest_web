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
  weather: [
    {
      texture: 'leaf',
      count: 54,
      size: 0.17,
      color: [0.62, 0.66, 0.3],
      opacity: 1,
      velocity: [0.35, -0.55, 0.2],
      sway: 0.9,
      windResponse: 2,
      glows: false,
      tumbles: true,
    },
    // Pólen contra o sol: é o que dá corpo aos raios de luz.
    {
      texture: 'soft',
      count: 130,
      size: 0.035,
      color: [1.5, 1.35, 0.8],
      opacity: 0.5,
      velocity: [0.08, 0.03, 0.05],
      sway: 0.6,
      windResponse: 1,
      glows: true,
    },
  ],
  shafts: { per100m2: 5, color: [0.34, 0.3, 0.17] },
  water: 0x1d2a1c,
  snow: 0,
  energy: [0.8, 2.4, 0.6],
  // Laranja destoa do verde da mata: o aviso aparece mesmo no canto da tela.
  warning: { light: '#ff5a14', spark: [3, 1, 0.2] },
};
