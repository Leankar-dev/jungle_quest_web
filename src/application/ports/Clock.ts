/** Data e hora reais, em milissegundos. O tempo *do jogo* vem do GameLoop. */
export interface Clock {
  now(): number;
}
