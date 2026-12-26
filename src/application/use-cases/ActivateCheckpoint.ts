import { type Checkpoint } from '@domain/level/LevelRun';
import { type Deps } from './UseCaseDeps';

export class ActivateCheckpoint {
  constructor(private readonly deps: Deps<'session'>) {}

  execute(checkpoint: Checkpoint): void {
    const attempt = this.deps.session.activeAttempt;
    if (!attempt || attempt.run.checkpoint?.id === checkpoint.id) return;
    this.deps.session.update(attempt, { run: attempt.run.activateCheckpoint(checkpoint) }, [
      { type: 'CheckpointActivated', checkpoint },
    ]);
  }
}
