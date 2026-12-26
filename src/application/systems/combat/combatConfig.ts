/** Todos os números do combate. Metros, segundos e graus. Origem: docs/00-visao-do-jogo.md. */
export const CRAWLER = {
  sightDistance: 8,
  fieldOfViewDegrees: 120,
  /** Sem ver o jogador por este tempo, desiste. */
  memorySeconds: 3,
  noticeSeconds: 0.4,
  /** O aviso do bote. Experimente 0,10 e 0,60. */
  windupSeconds: 0.28,
  /** Do fim do aviso até o golpe acertar: 0,28 + 0,12 = 0,40 s, como no clipe. */
  strikeSeconds: 0.12,
  /** Enquanto o golpe ainda fere, depois de acertar. */
  strikeWindow: 0.06,
  recoverSeconds: 0.6,
  staggerSeconds: 0.45,
  /** Some depois da animação de morte (1,10 s). */
  corpseSeconds: 1.6,

  patrolSpeed: 1.2,
  chaseSpeed: 3.2,
  lungeSpeed: 7,
  staggerSpeed: 4,
  turnRate: 9,
  /** Mirando o bote, gira devagar: quem sai de lado escapa. */
  windupTurnRate: 3,
  /** A que distância prepara o bote. */
  attackDistance: 1.8,
  attackAngleDegrees: 25,
  /** Quanto pode se afastar da área de patrulha ao perseguir. */
  chaseMargin: 9,
  /** Distância mínima entre dois rastejantes. */
  spacing: 1.5,

  /** Tamanho do corpo para golpes e empurrões. As patas ficam de fora: a área é menor que a imagem. */
  bodyRadius: 0.5,
  centerHeight: 0.4,
  topHeight: 0.75,
  /** Área do bote: uma esfera à frente do corpo. */
  strikeReach: 0.65,
  strikeRadius: 0.45,
} as const;

export const AXE = {
  /** Parte do clipe `attack` em que a lâmina corta. */
  activeFrom: 0.2,
  activeTo: 0.36,
  /** Esfera à frente do jogador. */
  reach: 0.9,
  height: 0.6,
  radius: 0.7,
} as const;

export const PLAYER_BODY = { radius: 0.3, height: 1.8 } as const;

export const IMPACT = {
  /** Um instante parado faz o golpe parecer pesado. */
  freezeSeconds: 0.06,
  /** De 0 a 1. */
  hitShake: 0.35,
  hurtShake: 0.6,
  /** Quicar no inimigo; segurando o pulo, vai mais alto. */
  bounceHeight: 0.9,
  heldBounceHeight: 1.5,
  knockbackSpeed: 5,
  knockbackLift: 3.2,
  /** Sem controle enquanto é empurrado. */
  knockbackSeconds: 0.25,
  /** Só recua se houver chão a esta distância: um golpe não deve custar também a queda. */
  knockbackDistance: 1.4,
} as const;

export const PROJECTILE = {
  /** A pedra tem 0,30 m de raio. */
  radius: 0.22,
  speed: 6,
  lifeSeconds: 4,
  /** Quantos existem ao todo. Nunca se criam outros durante a fase. */
  poolSize: 12,
} as const;

export const LAUNCHER = {
  /** Lado do bloco de pedra. */
  size: 0.9,
  muzzleHeight: 0.55,
  warningSeconds: 0.8,
} as const;

export const BARREL = {
  radius: 0.37,
  height: 0.91,
  debrisSeconds: 3,
  heartChance: 0.35,
  heartReach: 1,
} as const;

export const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;
