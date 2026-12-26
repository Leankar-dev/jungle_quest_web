/** Tudo que muda a aparência de um mundo. Mundo novo = dados novos, sem `if` no código. */
export interface WorldTheme {
  readonly hdri: string;
  /** Luz que o céu joga na cena. */
  readonly environmentIntensity: number;
  /** Brilho do céu como imagem de fundo. */
  readonly backgroundIntensity: number;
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
}
