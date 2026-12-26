import { type WorldCue } from '@application/events/GameEvent';

/**
 * Como um chão responde aos pés. O movimento lê estes números e não sabe em que mundo está:
 * chão novo = uma linha em `SURFACES`, sem mexer no `PlayerMotor`.
 */
export interface SurfaceProfile {
  /** Multiplicam os valores do `MovementConfig`: 1 é o chão comum. */
  readonly acceleration: number;
  readonly braking: number;
  readonly speedFactor: number;
  /** Quantos metros os pés afundam por segundo. */
  readonly sinkSpeed: number;
  /** Encostar custa um coração e devolve ao chão seguro, como cair no vazio. */
  readonly burns: boolean;
  /** Toca ao pisar. */
  readonly sound: WorldCue | null;
}

export const SURFACES = {
  firm: { acceleration: 1, braking: 1, speedFactor: 1, sinkSpeed: 0, burns: false, sound: null },
  // Freia pouco, mas ainda obedece: escorregar é aceitável, um botão que não responde não é.
  ice: {
    acceleration: 0.3,
    braking: 0.07,
    speedFactor: 1.1,
    sinkSpeed: 0,
    burns: false,
    sound: 'ice_step',
  },
  // Na ladeira, quem acelera é a descida: sem apertar nada, o jogador já desliza.
  slope: {
    acceleration: 0.35,
    braking: 0,
    speedFactor: 1.7,
    sinkSpeed: 0,
    burns: false,
    sound: 'ice_step',
  },
  quicksand: {
    acceleration: 0.5,
    braking: 1,
    speedFactor: 0.42,
    sinkSpeed: 0.45,
    burns: false,
    sound: 'quicksand_step',
  },
  lava: {
    acceleration: 1,
    braking: 1,
    speedFactor: 0.5,
    sinkSpeed: 0,
    burns: true,
    sound: null,
  },
} as const satisfies Readonly<Record<string, SurfaceProfile>>;

export type SurfaceKind = keyof typeof SURFACES;

export const SLIDE = {
  /** Descendo a favor, em m/s² e em m/s. */
  acceleration: 9,
  maxSpeed: 11,
  /** Quanto o direcional contrário ainda segura: dá para dosar, mas não para parar. */
  resistance: 0.2,
} as const;

export const SINKING = {
  /** Até o peito: a esta profundidade, a areia engole. */
  maxDepth: 1.15,
  /** Quanto cada pulo solta o corpo. */
  escapePerJump: 0.4,
  /** Fração da altura do pulo perdida no fundo. */
  jumpLoss: 0.65,
  /** Com que rapidez o corpo se solta no ar e no chão firme, em m/s. */
  airRelease: 0.8,
  firmRelease: 3,
} as const;
