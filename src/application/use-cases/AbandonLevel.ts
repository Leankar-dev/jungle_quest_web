import { type TransitionError } from '@application/systems/GameStateMachine';
import { err, ok, type Result } from '@domain/shared/Result';
import { announceAchievements, commitProgress } from './progressCommit';
import { type Deps } from './UseCaseDeps';

/** Sair para o mapa pelo menu de pausa. */
export class AbandonLevel {
  constructor(private readonly deps: Deps<'events' | 'session' | 'state' | 'repository'>) {}

  async execute(): Promise<Result<void, TransitionError | 'no_attempt'>> {
    const { events, session, state } = this.deps;
    const { attempt } = session;
    if (!attempt) return err('no_attempt');
    const moved = state.moveTo('map');
    if (!moved.ok) return moved;

    session.end();
    const earned = await commitProgress(this.deps, session.progress.recordAttempt(attempt.run));
    events.publish({ type: 'LevelAbandoned', levelId: attempt.run.definition.id });
    announceAchievements(this.deps, earned);
    return ok(undefined);
  }
}
