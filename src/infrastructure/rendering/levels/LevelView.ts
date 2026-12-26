import { type PlayerFrame } from '@application/systems/player/PlayerController';
import { type EntityId } from '@domain/shared/ids';

/** O que o desenho pergunta ao jogo a cada quadro. Só leitura. */
export interface LevelView {
  readonly player: { frameAt(alpha: number): PlayerFrame };
  readonly isPortalOpen: boolean;
  readonly activeCheckpoint: EntityId | null;
  isTaken(id: EntityId): boolean;
  /** Relógio do cenário, que move as plataformas. */
  secondsAt(alpha: number): number;
}
