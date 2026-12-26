/** O que o jogador quer fazer, sem dizer se veio de tecla, controle ou toque. */
export interface PlayerIntent {
  /** X é direita, Y é frente. O tamanho vai de 0 a 1. */
  readonly move: { readonly x: number; readonly y: number };
  /** Quanto girar a câmera, em radianos. X positivo é direita, Y positivo é para cima. */
  readonly look: { readonly x: number; readonly y: number };
  /** Verdadeiro enquanto o botão está apertado: é assim que soltar cedo encurta o pulo. */
  readonly jump: boolean;
  readonly attack: boolean;
  readonly sprint: boolean;
  readonly pause: boolean;
}

export const NO_INTENT: PlayerIntent = {
  move: { x: 0, y: 0 },
  look: { x: 0, y: 0 },
  jump: false,
  attack: false,
  sprint: false,
  pause: false,
};

export interface InputPort {
  /** Chame uma vez por passo: um toque rápido aparece em uma leitura e some na seguinte. */
  read(deltaSeconds: number): PlayerIntent;
}
