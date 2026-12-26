import { type GameSession } from './GameSession';

/** Avança o tempo da fase e a invencibilidade. Chamado a cada passo fixo do laço. */
export class AttemptClock {
  constructor(private readonly session: GameSession) {}

  advance(deltaSeconds: number): void {
    const attempt = this.session.activeAttempt;
    if (!attempt) return;
    this.session.update(attempt, {
      run: attempt.run.tick(deltaSeconds),
      vitals: attempt.vitals.tick(deltaSeconds),
    });
  }
}
