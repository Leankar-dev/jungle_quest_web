import { type GameEventBus } from '@application/events/GameEvent';
import { type ProgressRepository } from '@application/ports/ProgressRepository';
import { type SettingsStore } from '@application/settings/SettingsStore';
import { type GameSession } from '@application/systems/GameSession';
import { type GameStateMachine } from '@application/systems/GameStateMachine';

/** O que vive do início ao fim da página, de uma fase para outra. */
export interface GameServices {
  readonly events: GameEventBus;
  readonly session: GameSession;
  readonly state: GameStateMachine;
  readonly repository: ProgressRepository;
  readonly settings: SettingsStore;
}
