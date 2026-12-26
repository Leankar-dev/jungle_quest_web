import { PlayerProgress } from '@domain/progress/PlayerProgress';
import { err, ok, type Result } from '@domain/shared/Result';
import { saveProgress } from './progressCommit';
import { type Deps } from './UseCaseDeps';

/** Apaga tudo. Pedir confirmação ao jogador é papel da interface. */
export class ResetProgress {
  constructor(private readonly deps: Deps<'events' | 'session' | 'repository'>) {}

  async execute(): Promise<Result<void, 'level_in_progress'>> {
    const { events, session } = this.deps;
    if (session.attempt) return err('level_in_progress');
    session.progress = PlayerProgress.empty();
    await saveProgress(this.deps);
    events.publish({ type: 'ProgressReset' });
    return ok(undefined);
  }
}
