import { type RandomSource } from '@application/ports/RandomSource';

/** Sorteio de verdade. Nos testes, entra o `SeededRandom`, que sempre repete. */
export class SystemRandom implements RandomSource {
  next(): number {
    return Math.random();
  }
}
