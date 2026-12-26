import { type AnimationState } from '@application/systems/player/PlayerAnimation';

export interface ClipSettings {
  readonly clip: string;
  readonly loop: boolean;
  /** Velocidade, em m/s, para a qual os passos do clipe foram feitos. */
  readonly naturalSpeed?: number;
  /** Pula o começo do clipe, em segundos. */
  readonly startAt?: number;
  /** Duração da mistura com a animação anterior, em segundos. */
  readonly fade: number;
}

export const EXPLORER_CLIPS: Readonly<Record<AnimationState, ClipSettings>> = {
  idle: { clip: 'idle', loop: true, fade: 0.2 },
  idleLook: { clip: 'idle_look', loop: true, fade: 0.2 },
  walk: { clip: 'walk', loop: true, naturalSpeed: 1.4, fade: 0.15 },
  run: { clip: 'run', loop: true, naturalSpeed: 3.07, fade: 0.15 },
  sprint: { clip: 'sprint', loop: true, naturalSpeed: 5.84, fade: 0.15 },
  // O clipe começa agachando, mas o pulo sai na hora do botão: pula-se o preparo.
  jumpStart: { clip: 'jump_start', loop: false, startAt: 0.14, fade: 0.1 },
  airborne: { clip: 'jump_loop', loop: true, fade: 0.2 },
  land: { clip: 'land', loop: false, fade: 0.1 },
  attack: { clip: 'attack', loop: false, fade: 0.1 },
  hurt: { clip: 'hit', loop: false, fade: 0.1 },
  dead: { clip: 'death', loop: false, fade: 0.15 },
  victory: { clip: 'victory', loop: true, fade: 0.2 },
};

/** Passos no ritmo do deslocamento: é o que impede os pés de deslizarem. */
export function timeScaleFor({ naturalSpeed }: ClipSettings, speed: number): number {
  return naturalSpeed === undefined ? 1 : speed / naturalSpeed;
}
