import {
  type LoadedProgress,
  type ProgressOrigin,
  type ProgressRepository,
} from '@application/ports/ProgressRepository';
import { PlayerProgress } from '@domain/progress/PlayerProgress';

export class FakeProgressRepository implements ProgressRepository {
  readonly saves: PlayerProgress[] = [];
  loadError: Error | null = null;
  saveError: Error | null = null;

  constructor(
    private readonly stored: PlayerProgress = PlayerProgress.empty(),
    private readonly origin: ProgressOrigin = 'saved',
  ) {}

  load(): Promise<LoadedProgress> {
    if (this.loadError) return Promise.reject(this.loadError);
    return Promise.resolve({ progress: this.saves.at(-1) ?? this.stored, origin: this.origin });
  }

  save(progress: PlayerProgress): Promise<void> {
    if (this.saveError) return Promise.reject(this.saveError);
    this.saves.push(progress);
    return Promise.resolve();
  }
}
