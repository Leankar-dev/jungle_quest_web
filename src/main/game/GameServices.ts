import { type GameEventBus } from '@application/events/GameEvent';
import { type ProgressRepository } from '@application/ports/ProgressRepository';
import { type GameSession } from '@application/systems/GameSession';

/** O que vive do início ao fim da página, de uma fase para outra. */
export interface GameServices {
  readonly events: GameEventBus;
  readonly session: GameSession;
  readonly repository: ProgressRepository;
}
