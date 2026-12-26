import { type GameEventBus } from '@application/events/GameEvent';
import { type GameState } from '@application/events/GameState';
import { err, ok, type Result } from '@domain/shared/Result';

export type { GameState };

const TRANSITIONS: Readonly<Record<GameState, readonly GameState[]>> = {
  boot: ['menu'],
  menu: ['map', 'loading'],
  map: ['menu', 'loading'],
  loading: ['playing', 'map'],
  playing: ['paused', 'level_completed', 'game_over'],
  // Para 'loading': recomeçar a fase.
  paused: ['playing', 'map', 'loading'],
  level_completed: ['map', 'loading'],
  game_over: ['map', 'loading'],
};

export type TransitionError = 'invalid_transition';

export class GameStateMachine {
  private state: GameState = 'boot';

  constructor(private readonly events: GameEventBus) {}

  get current(): GameState {
    return this.state;
  }

  moveTo(next: GameState): Result<GameState, TransitionError> {
    const from = this.state;
    if (!TRANSITIONS[from].includes(next)) return err('invalid_transition');
    this.state = next;
    this.events.publish({ type: 'GameStateChanged', from, to: next });
    return ok(next);
  }
}
