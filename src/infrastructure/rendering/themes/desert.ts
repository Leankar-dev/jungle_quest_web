import { type WeatherLayer, type WorldTheme } from './WorldTheme';

const dust: WeatherLayer = {
  texture: 'soft',
  count: 260,
  size: 0.05,
  color: [1, 0.72, 0.42],
  opacity: 0.4,
  velocity: [0.5, 0.05, 0.2],
  sway: 0.4,
  windResponse: 5,
  glows: false,
};

export const desertTheme: WorldTheme = {
  hdri: 'hdri/desert.hdr',
  environmentIntensity: 0.65,
  backgroundIntensity: 0.65,
  exposure: 1,
  sun: { color: 0xffc98a, intensity: 5, azimuth: 160, minElevation: 32 },
  fog: { color: 0xb99a80, density: 0.0055 },
  terrain: { ground: 'textures/desert/ground', rock: 'textures/desert/rock', tileMeters: 4 },
  wind: 0.03,
  weather: [dust],
  heat: 0.7,
  water: 0x1f4a4a,
  snow: 0,
  energy: [3, 1.7, 0.4],
  // O brilho do deserto já é âmbar: o aviso é vermelho.
  warning: { light: '#ff1a1a', spark: [3.4, 0.25, 0.2] },
  storm: {
    backgroundIntensity: 0.6,
    hidesSky: true,
    heat: 0,
    sun: { color: 0xffb070, intensity: 2.6, azimuth: 160, minElevation: 42 },
    fog: { color: 0xb08458, density: 0.034 },
    weather: [
      { ...dust, count: 900, size: 0.06, opacity: 0.6, velocity: [7, -0.3, 2.5], sway: 0.6 },
      {
        ...dust,
        texture: 'smoke',
        count: 46,
        size: 5,
        color: [0.62, 0.42, 0.25],
        opacity: 0.16,
        velocity: [5, 0, 1.8],
      },
    ],
  },
};
