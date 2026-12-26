import { type WeatherLayer, type WorldTheme } from './WorldTheme';

const snowfall: WeatherLayer = {
  texture: 'snow',
  count: 700,
  size: 0.07,
  color: [0.95, 0.98, 1.05],
  opacity: 0.85,
  velocity: [0.3, -1.1, 0.2],
  sway: 0.5,
  windResponse: 3,
  glows: false,
};

export const iceTheme: WorldTheme = {
  hdri: 'hdri/ice.hdr',
  environmentIntensity: 0.7,
  backgroundIntensity: 0.55,
  // Neve nunca é branco puro: exposição baixa e luz do céu azulada guardam o relevo.
  exposure: 0.9,
  sun: { color: 0xfff0dc, intensity: 3.2, azimuth: -130, minElevation: 34 },
  fog: { color: 0x9db4cc, density: 0.011 },
  terrain: { ground: 'textures/ice/ground', rock: 'textures/ice/rock', tileMeters: 4 },
  wind: 0.02,
  weather: [snowfall],
  water: 0x16303f,
  snow: 1,
  energy: [0.5, 1.9, 3],
  warning: { light: '#ff5a14', spark: [3, 1, 0.2] },
  storm: {
    hidesSky: true,
    sun: { color: 0xdfe8f5, intensity: 1.7, azimuth: -130, minElevation: 46 },
    environmentIntensity: 0.85,
    fog: { color: 0x9fb0c4, density: 0.036 },
    weather: [
      { ...snowfall, count: 2200, velocity: [5.5, -3, 2.2], sway: 0.35 },
      {
        ...snowfall,
        texture: 'smoke',
        count: 40,
        size: 5,
        color: [0.72, 0.8, 0.9],
        opacity: 0.14,
        velocity: [4.5, -0.3, 1.8],
      },
    ],
  },
};
