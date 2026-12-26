import { type WorldId } from '@domain/shared/ids';
import { type StunKind } from './stunStrategies';

export type AttackKind = 'slam' | 'throw' | 'charge';

/** O que muda na metade da vida, além do ritmo. */
export type EnrageKind = 'summon' | 'sandstorm' | 'ice_floor' | 'rising_lava';

export interface AttackChoice {
  readonly kind: AttackKind;
  /** Quanto maior, mais provável entre os golpes que servem a esta distância. */
  readonly weight: number;
  readonly minDistance: number;
  readonly maxDistance: number;
}

/** Um chefe inteiro. A máquina (`BossBrain`) e a luta (`BossFight`) são as mesmas para todos. */
export interface BossConfig {
  /** Define a vida e o modelo. */
  readonly world: WorldId;
  readonly attacks: readonly AttackChoice[];
  readonly stun: StunKind;
  readonly enrage: EnrageKind;
  readonly walkSpeed: number;
  /** Anda até ficar a esta distância do jogador. */
  readonly keepDistance: number;
  /** Tempo andando entre dois golpes: na primeira e na segunda metade da luta. */
  readonly restSeconds: readonly [calm: number, enraged: number];
  /** Quanto a pedra demora no ar. */
  readonly stoneSeconds: number;
}

export const BOSSES: Readonly<Record<WorldId, BossConfig>> = {
  forest: {
    world: 'forest',
    attacks: [
      { kind: 'slam', weight: 2, minDistance: 0, maxDistance: 7 },
      { kind: 'throw', weight: 3, minDistance: 4, maxDistance: 30 },
    ],
    stun: 'stuck_fists',
    enrage: 'summon',
    walkSpeed: 1.7,
    keepDistance: 3.2,
    restSeconds: [3.4, 2],
    stoneSeconds: 1.2,
  },
  desert: {
    world: 'desert',
    attacks: [
      { kind: 'charge', weight: 3, minDistance: 3, maxDistance: 30 },
      { kind: 'slam', weight: 2, minDistance: 0, maxDistance: 6 },
      { kind: 'throw', weight: 2, minDistance: 4, maxDistance: 30 },
    ],
    stun: 'broken_pillar',
    enrage: 'sandstorm',
    walkSpeed: 1.9,
    keepDistance: 4.5,
    restSeconds: [3, 1.8],
    stoneSeconds: 1.1,
  },
  ice: {
    world: 'ice',
    attacks: [
      { kind: 'slam', weight: 4, minDistance: 0, maxDistance: 8 },
      { kind: 'throw', weight: 2, minDistance: 4, maxDistance: 30 },
    ],
    stun: 'fallen_icicle',
    enrage: 'ice_floor',
    walkSpeed: 2.1,
    keepDistance: 3.4,
    restSeconds: [2.6, 1.6],
    stoneSeconds: 1.1,
  },
  volcano: {
    world: 'volcano',
    attacks: [
      { kind: 'throw', weight: 4, minDistance: 3, maxDistance: 30 },
      { kind: 'slam', weight: 2, minDistance: 0, maxDistance: 7 },
    ],
    stun: 'returned_stone',
    enrage: 'rising_lava',
    walkSpeed: 1.8,
    keepDistance: 5.5,
    restSeconds: [2.6, 1.6],
    // Mais lenta: é ela que o jogador precisa rebater.
    stoneSeconds: 1.35,
  },
};

/** Os avisos terminam junto com os clipes: 1,15 s e 1,00 s (docs/02-catalogo-de-assets.md). */
export const ATTACK_SECONDS: Readonly<
  Record<AttackKind, { readonly warning: number; readonly recover: number }>
> = {
  slam: { warning: 1.15, recover: 0.95 },
  throw: { warning: 1, recover: 0.6 },
  charge: { warning: 1.1, recover: 0.9 },
};

export const BOSS = {
  /** Sai do chão e ruge. Um toque em pular ou atacar encurta. */
  riseSeconds: 1.4,
  arrivalSeconds: 3.6,
  skipAfterSeconds: 0.4,
  roarSeconds: 2.2,
  /** O mesmo golpe, no máximo, tantas vezes seguidas. */
  maxRepeats: 2,

  height: 4.11,
  bodyRadius: 1.25,
  /** Meia abertura do leque, à frente dele, em que o machado alcança o núcleo. */
  coreHalfAngleDegrees: 75,
  turnRate: 2.6,
  /** Avisando, mira devagar; nos últimos instantes, nem isso: é quando dá para escapar. */
  warningTurnRate: 1.6,
  aimLockSeconds: 0.35,
} as const;

export const SHOCK_WAVE = {
  /** Onde os punhos batem, à frente do corpo. */
  fistReach: 1.7,
  speed: 8,
  maxRadius: 13,
  /** Espessura que fere e altura que é preciso passar. */
  halfThickness: 0.4,
  height: 0.5,
} as const;

export const CHARGE = {
  speed: 11,
  maxDistance: 17,
  /** Fere quem estiver a esta distância do centro do corpo. */
  hitRadius: 1.5,
} as const;

export const STONE = {
  radius: 0.5,
  /** Do centro do corpo até a mão que solta: para o lado, para o alto e para a frente. */
  hand: { side: -1.1, up: 3.7, ahead: 0.9 },
  gravity: 16,
  /** Raio da marca no chão, que é também o do estrago. */
  splashRadius: 1.3,
  splashHeight: 1.2,
  poolSize: 4,
  returnSpeed: 18,
  /** Rebater é generoso: vale do começo do golpe e um pouco além da lâmina. */
  returnFrom: 0.06,
  returnTo: 0.38,
  returnReach: 2.5,
  returnHalfAngleDegrees: 100,
  chestHeight: 2.4,
} as const;

export const PILLAR = {
  size: 1.5,
  height: 4.4,
  radius: 0.85,
  /** Volta depois deste tempo, para a arena nunca ficar sem saída. */
  goneSeconds: 8,
  riseSeconds: 1.2,
  /** Não nasce embaixo de ninguém. */
  clearance: 2.6,
} as const;

/** Quantas estalactites cada pancada solta: as mais próximas do chefe. */
export const ICICLES_PER_SLAM = 3;

export const ENDING = {
  /** Câmera lenta no golpe final. */
  slowSeconds: 1.3,
  slowScale: 0.3,
  portalSeconds: 2.4,
  bossSeconds: 5,
  chestSeconds: 2.2,
} as const;
