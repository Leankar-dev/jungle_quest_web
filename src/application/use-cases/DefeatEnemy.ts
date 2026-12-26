import { type EntityId } from '@domain/shared/ids';
import { type Deps } from './UseCaseDeps';

/** Conta um rastejante derrotado para o objetivo e as estatísticas. */
export class DefeatEnemy {
  constructor(private readonly deps: Deps<'session'>) {}

  execute(id: EntityId): void {
    const attempt = this.deps.session.activeAttempt;
    if (!attempt) return;
    const run = attempt.run.defeatEnemy(id);
    if (run.enemiesDefeated === attempt.run.enemiesDefeated) return;
    this.deps.session.update(attempt, { run }, [
      { type: 'EnemyCounted', id, defeated: run.enemiesDefeated },
    ]);
  }
}
