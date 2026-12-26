import { type GameSession } from './GameSession';

/** Avança o tempo da fase e a invencibilidade. Chamado a cada passo fixo do laço. */
export class AttemptClock {
  constructor(private readonly session: GameSession) {}

  advance(deltaSeconds: number): void {
    const attempt = this.session.activeAttempt;
    if (!attempt) return;
    const run = attempt.run.tick(deltaSeconds);
    const seconds = Math.floor(run.elapsedSeconds);
    // A tela mostra segundos: avisar a cada passo seria 60 vezes mais trabalho por nada.
    const ticked = seconds > Math.floor(attempt.run.elapsedSeconds);
    this.session.update(
      attempt,
      { run, vitals: attempt.vitals.tick(deltaSeconds) },
      ticked ? [{ type: 'ClockTicked', seconds }] : [],
    );
  }
}
