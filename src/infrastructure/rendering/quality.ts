export type QualityLevel = 'low' | 'medium' | 'high';

export interface QualitySettings {
  readonly maxPixelRatio: number;
  /** Nitidez do chão visto de lado. A 1080p, 8 custa 5 ms a mais que 2 em vídeo integrado. */
  readonly anisotropy: number;
  readonly shadowMapSize: number;
  /** Lado do quadrado com sombra ao redor do jogador, em metros. */
  readonly shadowArea: number;
  /** Sombra de contato. Custa 10 ms a 1080p em vídeo integrado, com muitas ou poucas amostras. */
  readonly ambientOcclusion: boolean;
  /** Luzes da fogueira e da lava. Sem elas, resta o brilho dos materiais. */
  readonly pointLights: boolean;
  readonly bloom: boolean;
  /** Fração das plantas desenhadas. */
  readonly vegetationDensity: number;
  /** Fração das partículas: clima, poeira e faíscas. */
  readonly particles: number;
  /** Partículas, água e raios de luz se dissolvem perto das superfícies. */
  readonly softEdges: boolean;
  /** Fração dos raios de luz. Cada um cobre muitos pixels. */
  readonly lightShafts: number;
  readonly heatHaze: boolean;
}

export const QUALITY: Readonly<Record<QualityLevel, QualitySettings>> = {
  low: {
    maxPixelRatio: 0.6,
    anisotropy: 2,
    shadowMapSize: 512,
    shadowArea: 26,
    ambientOcclusion: false,
    pointLights: false,
    bloom: false,
    vegetationDensity: 0.35,
    particles: 0.35,
    softEdges: false,
    lightShafts: 0,
    heatHaze: false,
  },
  medium: {
    maxPixelRatio: 0.75,
    anisotropy: 2,
    shadowMapSize: 1024,
    shadowArea: 40,
    ambientOcclusion: false,
    pointLights: true,
    bloom: true,
    vegetationDensity: 0.65,
    particles: 0.65,
    softEdges: true,
    lightShafts: 0.5,
    heatHaze: false,
  },
  high: {
    maxPixelRatio: 2,
    anisotropy: 8,
    shadowMapSize: 4096,
    shadowArea: 56,
    ambientOcclusion: true,
    pointLights: true,
    bloom: true,
    vegetationDensity: 1,
    particles: 1,
    softEdges: true,
    lightShafts: 1,
    heatHaze: true,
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

/**
 * O iOS derruba a placa de vídeo da página que passa da cota de memória. Com as texturas
 * originais, uma fase ocupa quase 500 MB; reduzidas, somem na tela pequena sem que se note.
 * Depende do aparelho, e não do nível escolhido nas opções: a memória dele não muda.
 */
export function maxTextureSize({ touch, memoryGb }: Hardware): number | null {
  return touch || (memoryGb !== null && memoryGb < 4) ? 512 : null;
}

/** Só o ponto de partida: na dúvida, prefere o nível mais leve. */
export function chooseQuality({ cores, memoryGb, touch, gpu }: Hardware): QualityLevel {
  if (touch || cores < 4 || (memoryGb !== null && memoryGb < 4)) return 'low';
  if (gpu !== null && SOFTWARE_GPU.test(gpu)) return 'low';
  return gpu !== null && DEDICATED_GPU.test(gpu) ? 'high' : 'medium';
}
