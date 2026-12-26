import { type GameEvent, type GameEventBus } from '@application/events/GameEvent';
import { definitionWith, heartsWith, NO_ASSISTANCE } from '@domain/level/Assistance';
import { type LevelDefinition } from '@domain/level/LevelDefinition';
import { LevelRun } from '@domain/level/LevelRun';
import { PlayerVitals } from '@domain/player/PlayerVitals';
import { PlayerProgress } from '@domain/progress/PlayerProgress';

export interface Attempt {
  readonly run: LevelRun;
  readonly vitals: PlayerVitals;
}

/**
 * O único lugar que muda: guarda os valores imutáveis do domínio que valem *agora*.
 * Os casos de uso calculam o próximo valor e o entregam aqui.
 */
export class GameSession {
  private currentAttempt: Attempt | null = null;

  constructor(
    private readonly events: GameEventBus,
    public progress: PlayerProgress = PlayerProgress.empty(),
  ) {}

  get attempt(): Attempt | null {
    return this.currentAttempt;
  }

  /** A tentativa, só se o jogador puder agir: fase em andamento e personagem de pé. */
  get activeAttempt(): Attempt | null {
    const attempt = this.currentAttempt;
    return attempt?.run.status === 'in_progress' && !attempt.vitals.isDown ? attempt : null;
  }

  begin(definition: LevelDefinition, assistance = NO_ASSISTANCE): void {
    this.currentAttempt = {
      run: LevelRun.start(definitionWith(definition, assistance)),
      vitals: PlayerVitals.initial(undefined, heartsWith(assistance)),
    };
  }

  end(): void {
    this.currentAttempt = null;
  }

  /**
   * Troca o estado e só depois avisa, para que todo ouvinte já encontre os valores novos.
   * Os avisos sobre portal e objetivo saem daqui, seja qual for a ação que os causou.
   */
  update(previous: Attempt, change: Partial<Attempt>, happened: readonly GameEvent[] = []): void {
    const next = { ...previous, ...change };
    this.currentAttempt = next;
    for (const event of happened) this.events.publish(event);

    if (next.run.isPortalOpen && !previous.run.isPortalOpen) {
      this.events.publish({ type: 'PortalOpened' });
    }
    if (next.run.status === previous.run.status) return;
    if (next.run.status === 'completed') this.events.publish({ type: 'ObjectiveCompleted' });
    if (next.run.status === 'failed') this.events.publish({ type: 'TimeExpired' });
  }
}
