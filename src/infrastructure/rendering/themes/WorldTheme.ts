export type Rgb = readonly [r: number, g: number, b: number];

/** Uma camada de partículas no ar. */
export interface WeatherLayer {
  /** Arquivo em textures/particles/. */
  readonly texture: string;
  readonly count: number;
  /** Metros. */
  readonly size: number;
  /** Luz real: acima de 1, brilha no pós-processamento. */
  readonly color: Rgb;
  readonly opacity: number;
  /** m/s. */
  readonly velocity: Rgb;
  /** Vaivém lateral, em metros. */
  readonly sway: number;
  /** Quantas vezes a velocidade da rajada ela alcança: poeira voa, brasa quase não. */
  readonly windResponse: number;
  /** Soma luz em vez de cobrir. */
  readonly glows: boolean;
  /** Folha: gira e se mostra de lado enquanto cai. */
  readonly tumbles?: boolean;
}

/** Raios de luz que descem entre as copas. */
export interface ShaftSettings {
  readonly per100m2: number;
  readonly color: Rgb;
}

/** Tudo que muda a aparência de um mundo. Mundo novo = dados novos, sem `if` no código. */
export interface WorldTheme {
  readonly hdri: string;
  /** Luz que o céu joga na cena. */
  readonly environmentIntensity: number;
  /** Brilho do céu como imagem de fundo. */
  readonly backgroundIntensity: number;
  /** Na tempestade não se vê o céu: o fundo é a própria névoa. */
  readonly hidesSky?: boolean;
  readonly exposure: number;
  readonly sun: {
    readonly color: number;
    readonly intensity: number;
    /** Para onde o céu é girado: ângulo do sol em graus, 0 = +X e 90 = +Z. */
    readonly azimuth: number;
    /** Sol mais baixo que isto faria sombras compridas demais para jogar. Em graus. */
    readonly minElevation: number;
  };
  readonly fog: { readonly color: number; readonly density: number };
  readonly terrain: {
    readonly ground: string;
    readonly rock: string;
    /** Quantos metros uma repetição da textura cobre. */
    readonly tileMeters: number;
  };
  readonly wind: number;
  readonly weather: readonly WeatherLayer[];
  /** De 0 a 1: neve sobre pedras, troncos e ruínas. */
  readonly snow: number;
  /** Cor das faíscas da energia deste mundo. */
  readonly energy: Rgb;
  /** Luz do rastejante antes do bote. Precisa destoar da energia do mundo. */
  readonly warning: { readonly light: string; readonly spark: Rgb };
  readonly shafts?: ShaftSettings;
  /** 0 a 1: quanto o ar quente treme ao longe. */
  readonly heat?: number;
  readonly water: number;
  /** O que muda em uma fase de tempestade. */
  readonly storm?: Partial<Omit<WorldTheme, 'storm'>>;
}
