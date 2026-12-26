import { type LevelLayout } from '@application/levels/LevelLayout';

/** Quem monta o cenário e a física de uma fase. */
export interface LevelScene {
  /** Termina quando dá para jogar; rejeita se um arquivo não chegar. */
  prepare(layout: LevelLayout): Promise<void>;
}
