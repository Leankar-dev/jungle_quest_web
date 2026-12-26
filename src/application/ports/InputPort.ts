/** O que o jogador quer fazer, sem dizer se veio de tecla, controle ou toque. */
export interface PlayerIntent {
  /** Cada eixo vai de -1 a 1. */
  readonly move: { readonly x: number; readonly y: number };
  readonly look: { readonly x: number; readonly y: number };
  readonly jump: boolean;
  readonly attack: boolean;
  readonly sprint: boolean;
  readonly pause: boolean;
}

export interface InputPort {
  read(): PlayerIntent;
}
