import { type TransitionError } from '@application/systems/GameStateMachine';
import { err, ok, type Result } from '@domain/shared/Result';
import { closeAttempt } from './progressCommit';
import { type Deps } from './UseCaseDeps';

/** Sair para o mapa pelo menu de pausa. */
export class AbandonLevel {
  constructor(private readonly deps: Deps<'events' | 'session' | 'state' | 'repository'>) {}

  async execute(): Promise<Result<void, TransitionError | 'no_attempt'>> {
    const { session, state } = this.deps;
    const { attempt } = session;
    if (!attempt) return err('no_attempt');
    const moved = state.moveTo('map');
    if (!moved.ok) return moved;

    await closeAttempt(this.deps, attempt);
    return ok(undefined);
  }
}
