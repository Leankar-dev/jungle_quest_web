import {
  type LoadedProgress,
  type ProgressRepository,
} from '@application/ports/ProgressRepository';
import { PlayerProgress } from '@domain/progress/PlayerProgress';

/** Vale até fechar a página. */
export class MemoryProgressRepository implements ProgressRepository {
  private progress = PlayerProgress.empty();

  load(): Promise<LoadedProgress> {
    return Promise.resolve({ progress: this.progress, origin: 'memory' });
  }

  save(progress: PlayerProgress): Promise<void> {
    this.progress = progress;
    return Promise.resolve();
  }
}
