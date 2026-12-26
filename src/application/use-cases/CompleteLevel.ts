import { type TransitionError } from '@application/systems/GameStateMachine';
import { summarizeRun } from '@domain/level/LevelResult';
import { err, ok, type Result } from '@domain/shared/Result';
import { announceAchievements, commitProgress } from './progressCommit';
import { type Deps } from './UseCaseDeps';

export class CompleteLevel {
  constructor(private readonly deps: Deps<'events' | 'session' | 'state' | 'repository'>) {}

  async execute(): Promise<Result<void, TransitionError | 'level_not_completed'>> {
    const { events, session, state } = this.deps;
    const { attempt } = session;
    if (!attempt) return err('level_not_completed');
    const summary = summarizeRun(attempt.run, attempt.vitals.hearts);
    if (!summary.ok) return summary;
    const moved = state.moveTo('level_completed');
    if (!moved.ok) return moved;

    const result = summary.value;
    const progress = session.progress.recordCompletion(result);
    const starsGained = progress.totalStars - session.progress.totalStars;
    session.end();
    const earned = await commitProgress(this.deps, progress);

    events.publish({ type: 'LevelCompleted', result, starsGained });
    announceAchievements(this.deps, earned);
    return ok(undefined);
  }
}
