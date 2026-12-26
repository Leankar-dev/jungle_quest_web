import {
  type LoadedProgress,
  type ProgressRepository,
} from '@application/ports/ProgressRepository';
import { type PlayerProgress } from '@domain/progress/PlayerProgress';

/** Tenta o armazenamento principal; se ele não abrir, passa a usar a reserva até o fim. */
export class ResilientProgressRepository implements ProgressRepository {
  private active: ProgressRepository;

  constructor(
    primary: ProgressRepository,
    private readonly fallback: ProgressRepository,
    private readonly onFallback: (cause: unknown) => void,
  ) {
    this.active = primary;
  }

  async load(): Promise<LoadedProgress> {
    try {
      return await this.active.load();
    } catch (cause) {
      this.onFallback(cause);
      this.active = this.fallback;
      return this.active.load();
    }
  }

  save(progress: PlayerProgress): Promise<void> {
    return this.active.save(progress);
  }
}
