import { type GameEvent } from '@application/events/GameEvent';
import { type Attempt } from '@application/systems/GameSession';
import { livesEarnedByFragments } from '@domain/player/Lives';
import { type EntityId } from '@domain/shared/ids';
import { type Deps } from './UseCaseDeps';

export interface CollectibleItem {
  readonly kind: 'fragment' | 'key' | 'heart';
  readonly id: EntityId;
}

export class CollectItem {
  constructor(private readonly deps: Deps<'session'>) {}

  /** Devolve se o item foi consumido. Se não foi, ele continua no cenário. */
  execute({ kind, id }: CollectibleItem): boolean {
    const attempt = this.deps.session.activeAttempt;
    if (!attempt) return false;
    switch (kind) {
      case 'fragment':
        return this.collectFragment(attempt, id);
      case 'key':
        return this.collectKey(attempt, id);
      case 'heart':
        return this.collectHeart(attempt);
    }
  }

  private collectFragment(attempt: Attempt, id: EntityId): boolean {
    const { session } = this.deps;
    const run = attempt.run.collectFragment(id);
    if (run.fragments === attempt.run.fragments) return false;

    const events: GameEvent[] = [{ type: 'FragmentCollected', id, collected: run.fragments }];
    const collectedBefore = session.progress.stats.fragments;
    const extraLives = livesEarnedByFragments(
      collectedBefore + attempt.run.fragments,
      collectedBefore + run.fragments,
    );
    let { vitals } = attempt;
    for (let i = 0; i < extraLives; i++) {
      const gained = vitals.gainLife();
      vitals = gained.vitals;
      events.push(...gained.events);
    }
    session.update(attempt, { run, vitals }, events);
    return true;
  }

  private collectKey(attempt: Attempt, id: EntityId): boolean {
    const run = attempt.run.collectKey(id);
    if (run.keys === attempt.run.keys) return false;
    this.deps.session.update(attempt, { run }, [{ type: 'KeyCollected', id, collected: run.keys }]);
    return true;
  }

  private collectHeart(attempt: Attempt): boolean {
    const { vitals, events } = attempt.vitals.heal();
    if (events.length === 0) return false;
    this.deps.session.update(attempt, { vitals }, events);
    return true;
  }
}
