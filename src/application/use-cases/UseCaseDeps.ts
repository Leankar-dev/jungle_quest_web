import { type GameEventBus } from '@application/events/GameEvent';
import { type LevelRepository } from '@application/ports/LevelRepository';
import { type LevelScene } from '@application/ports/LevelScene';
import { type ProgressRepository } from '@application/ports/ProgressRepository';
import { type GameSession } from '@application/systems/GameSession';
import { type GameStateMachine } from '@application/systems/GameStateMachine';

export interface UseCaseDeps {
  readonly events: GameEventBus;
  readonly session: GameSession;
  readonly state: GameStateMachine;
  readonly levels: LevelRepository;
  readonly scene: LevelScene;
  readonly repository: ProgressRepository;
}

/** Cada caso de uso pede só o que usa: `Deps<'session' | 'events'>`. */
export type Deps<K extends keyof UseCaseDeps> = Pick<UseCaseDeps, K>;
