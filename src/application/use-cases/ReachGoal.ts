import { type LevelRun } from '@domain/level/LevelRun';
import { type Deps } from './UseCaseDeps';

export type Goal = 'portal' | 'chest' | 'boss';

const REACH: Readonly<Record<Goal, (run: LevelRun) => LevelRun>> = {
  portal: (run) => run.reachPortal(),
  chest: (run) => run.openChest(),
  boss: (run) => run.defeatBoss(),
};

/** O jogador tocou no portal, abriu o baú ou derrotou o chefe. Se vale, quem decide é o domínio. */
export class ReachGoal {
  constructor(private readonly deps: Deps<'session'>) {}

  execute(goal: Goal): void {
    const attempt = this.deps.session.activeAttempt;
    if (attempt) this.deps.session.update(attempt, { run: REACH[goal](attempt.run) });
  }
}
