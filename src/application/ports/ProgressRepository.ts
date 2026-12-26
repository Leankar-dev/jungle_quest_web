import { type PlayerProgress } from '@domain/progress/PlayerProgress';

/**
 * De onde veio o progresso:
 * - `saved`: recuperado; `new`: primeira visita;
 * - `corrupted`: o salvamento era ilegível, foi copiado e o progresso recomeçou;
 * - `memory`: não há onde salvar, então ele some ao fechar a página.
 */
export type ProgressOrigin = 'saved' | 'new' | 'corrupted' | 'memory';

export interface LoadedProgress {
  readonly progress: PlayerProgress;
  readonly origin: ProgressOrigin;
}

export interface ProgressRepository {
  load(): Promise<LoadedProgress>;
  save(progress: PlayerProgress): Promise<void>;
}
