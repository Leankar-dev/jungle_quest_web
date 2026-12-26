/** Todos os números do movimento. Metros e segundos. Origem: docs/00-visao-do-jogo.md. */
export interface MovementConfig {
  readonly runSpeed: number;
  readonly sprintSpeed: number;
  /** Quanto a velocidade muda por segundo. No chão, respostas quase imediatas. */
  readonly groundAcceleration: number;
  readonly groundBraking: number;
  /** No ar, menos controle: dá para corrigir o pulo, mas não desistir dele. */
  readonly airAcceleration: number;
  readonly airBraking: number;
  /** Rapidez do giro do corpo. Quanto maior, mais brusco. */
  readonly turnRate: number;
  /** Mais que o dobro da real (9,8): com a real, o pulo parece flutuar. */
  readonly gravity: number;
  /** A descida mais rápida que a subida dá peso ao pulo. */
  readonly fallGravityScale: number;
  /** Subindo com o botão solto, a gravidade aumenta: é o que faz o toque curto pular menos. */
  readonly shortJumpGravityScale: number;
  readonly maxFallSpeed: number;
  /** A velocidade inicial sai daqui: v = √(2 × gravidade × altura). */
  readonly jumpHeight: number;
  /** *Coyote time*: ainda pula este tempo depois de sair da borda. */
  readonly coyoteSeconds: number;
  /** *Jump buffer*: um pulo apertado antes de tocar o chão é lembrado por este tempo. */
  readonly jumpBufferSeconds: number;
}

export const DEFAULT_MOVEMENT: MovementConfig = {
  runSpeed: 4.6,
  sprintSpeed: 7,
  groundAcceleration: 40,
  groundBraking: 50,
  airAcceleration: 18,
  airBraking: 6,
  turnRate: 14,
  gravity: 25,
  fallGravityScale: 1.4,
  shortJumpGravityScale: 3,
  maxFallSpeed: 20,
  jumpHeight: 1.6,
  coyoteSeconds: 0.1,
  jumpBufferSeconds: 0.12,
};
