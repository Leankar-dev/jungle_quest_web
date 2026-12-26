import { type GameEventBus } from '@application/events/GameEvent';
import { type CompleteLevel } from '@application/use-cases/CompleteLevel';
import { type FailLevel } from '@application/use-cases/FailLevel';

interface LevelFlowOptions {
  readonly events: GameEventBus;
  readonly complete: CompleteLevel;
  readonly fail: FailLevel;
  readonly onError: (error: unknown) => void;
}

/**
 * Liga "o objetivo foi cumprido" a "a fase terminou". Assim, coletar ou derrotar não precisam
 * saber como uma fase acaba. Devolve a função que desliga.
 */
export function connectLevelFlow({ events, complete, fail, onError }: LevelFlowOptions) {
  const cancels = [
    events.on('ObjectiveCompleted', () => {
      complete.execute().catch(onError);
    }),
    events.on('GameOver', () => {
      fail.execute('no_lives').catch(onError);
    }),
    events.on('TimeExpired', () => {
      fail.execute('time_up').catch(onError);
    }),
  ];
  return () => {
    for (const cancel of cancels) cancel();
  };
}
