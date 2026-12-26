import { saveProgress } from './progressCommit';
import { type Deps } from './UseCaseDeps';

export class LoadProgress {
  constructor(private readonly deps: Deps<'events' | 'session' | 'repository'>) {}

  async execute(): Promise<void> {
    const { events, session, repository } = this.deps;
    const { progress, origin } = await repository.load();
    session.progress = progress;

    // Gravar já na primeira visita revela um armazenamento com defeito antes de haver o que perder.
    if (origin === 'new' || origin === 'corrupted') await saveProgress(this.deps);
    if (origin === 'corrupted' || origin === 'memory') {
      events.publish({ type: 'SaveWarning', reason: origin });
    }
  }
}
