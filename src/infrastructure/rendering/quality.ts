export type QualityLevel = 'low' | 'medium' | 'high';

export interface QualitySettings {
  readonly maxPixelRatio: number;
  readonly shadowMapSize: number;
  /** Lado do quadrado com sombra ao redor do jogador, em metros. */
  readonly shadowArea: number;
  readonly ambientOcclusion: 'off' | 'half' | 'full';
  readonly bloom: boolean;
  /** Fração das plantas desenhadas. */
  readonly vegetationDensity: number;
}

export const QUALITY: Readonly<Record<QualityLevel, QualitySettings>> = {
  low: {
    maxPixelRatio: 0.75,
    shadowMapSize: 1024,
    shadowArea: 36,
    ambientOcclusion: 'off',
    bloom: false,
    vegetationDensity: 0.35,
  },
  medium: {
    maxPixelRatio: 0.85,
    shadowMapSize: 2048,
    shadowArea: 44,
    ambientOcclusion: 'half',
    bloom: true,
    vegetationDensity: 0.65,
  },
  high: {
    maxPixelRatio: 2,
    shadowMapSize: 4096,
    shadowArea: 56,
    ambientOcclusion: 'full',
    bloom: true,
    vegetationDensity: 1,
  },
};

export interface Hardware {
  readonly cores: number;
  /** Só alguns navegadores informam. */
  readonly memoryGb: number | null;
  readonly touch: boolean;
  readonly gpu: string | null;
}

const SOFTWARE_GPU = /swiftshader|llvmpipe|basic render/i;
const DEDICATED_GPU = /nvidia|geforce|rtx|gtx|radeon\s*(rx|pro)|arc\S*\s*a\d|apple m\d/i;

/** Só o ponto de partida: na dúvida, prefere o nível mais leve. */
export function chooseQuality({ cores, memoryGb, touch, gpu }: Hardware): QualityLevel {
  if (touch || cores < 4 || (memoryGb !== null && memoryGb < 4)) return 'low';
  if (gpu !== null && SOFTWARE_GPU.test(gpu)) return 'low';
  return gpu !== null && DEDICATED_GPU.test(gpu) ? 'high' : 'medium';
}
