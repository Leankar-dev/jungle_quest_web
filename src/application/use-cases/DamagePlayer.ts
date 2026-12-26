import { type DamageSource } from '@domain/player/PlayerEvent';
import { type Deps } from './UseCaseDeps';

export interface Damage {
  readonly source: DamageSource;
  /** Só para golpes; queda sempre tira 1. */
  readonly amount?: number;
}

export class DamagePlayer {
  constructor(private readonly deps: Deps<'session'>) {}

  execute({ source, amount }: Damage): void {
    const { session } = this.deps;
    const attempt = session.activeAttempt;
    if (!attempt) return;

    const { vitals, events } =
      source === 'fall' ? attempt.vitals.fall() : attempt.vitals.damage(amount);
    if (events.length === 0) return;

    let run = attempt.run.recordDamage(attempt.vitals.hearts.current - vitals.hearts.current);
    if (vitals.isDown) run = run.recordLifeLost();
    session.update(attempt, { run, vitals }, events);
  }
}
