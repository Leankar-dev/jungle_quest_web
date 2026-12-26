import { type RespawnError } from '@domain/player/PlayerVitals';
import { err, ok, type Result } from '@domain/shared/Result';
import { type Deps } from './UseCaseDeps';

export class RespawnPlayer {
  constructor(private readonly deps: Deps<'session'>) {}

  /** Chamado quando a animação de morte termina. */
  execute(): Result<void, RespawnError | 'no_attempt'> {
    const { session } = this.deps;
    const { attempt } = session;
    if (!attempt) return err('no_attempt');
    const respawned = attempt.vitals.respawn();
    if (!respawned.ok) return respawned;
    session.update(attempt, { vitals: respawned.value }, [
      { type: 'PlayerRespawned', position: attempt.run.checkpoint?.position ?? null },
    ]);
    return ok(undefined);
  }
}
