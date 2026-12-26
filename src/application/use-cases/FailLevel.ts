import { type LevelFailure } from '@application/events/GameEvent';
import { type TransitionError } from '@application/systems/GameStateMachine';
import { err, ok, type Result } from '@domain/shared/Result';
import { announceAchievements, commitProgress } from './progressCommit';
import { type Deps } from './UseCaseDeps';

export class FailLevel {
  constructor(private readonly deps: Deps<'events' | 'session' | 'state' | 'repository'>) {}

  async execute(reason: LevelFailure): Promise<Result<void, TransitionError | 'no_attempt'>> {
    const { events, session, state } = this.deps;
    const { attempt } = session;
    if (!attempt) return err('no_attempt');
    const moved = state.moveTo('game_over');
    if (!moved.ok) return moved;

    session.end();
    const earned = await commitProgress(this.deps, session.progress.recordAttempt(attempt.run));
    events.publish({ type: 'LevelFailed', levelId: attempt.run.definition.id, reason });
    announceAchievements(this.deps, earned);
    return ok(undefined);
  }
}
