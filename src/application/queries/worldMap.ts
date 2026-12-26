import { type LevelDefinition } from '@domain/level/LevelDefinition';
import { type StarRating } from '@domain/level/StarRating';
import { type PlayerProgress } from '@domain/progress/PlayerProgress';
import { levelLockOf, type LockReason, worldLockOf } from '@domain/progress/UnlockPolicy';
import {
  LEVEL_SLOTS,
  type LevelId,
  levelIdOf,
  type LevelSlot,
  WORLD_IDS,
  type WorldId,
} from '@domain/shared/ids';

export const STARS_PER_LEVEL = 3;

export interface MapLevel {
  readonly id: LevelId;
  readonly slot: LevelSlot;
  readonly stars: StarRating;
  readonly bestSeconds: number | null;
  readonly lock: LockReason | null;
  /** Nula enquanto a fase não foi construída. */
  readonly definition: LevelDefinition | null;
}

export interface MapWorld {
  readonly id: WorldId;
  readonly lock: LockReason | null;
  readonly stars: number;
  readonly maxStars: number;
  readonly levels: readonly MapLevel[];
}

/** O mapa pronto para mostrar. A tela não consulta regra nenhuma: só desenha isto. */
export function buildWorldMap(
  progress: PlayerProgress,
  definitions: ReadonlyMap<LevelId, LevelDefinition>,
): readonly MapWorld[] {
  return WORLD_IDS.map((world) => {
    const levels = LEVEL_SLOTS.map((slot): MapLevel => {
      const id = levelIdOf(world, slot);
      return {
        id,
        slot,
        stars: progress.starsOf(id),
        bestSeconds: progress.bestOf(id)?.seconds ?? null,
        lock: levelLockOf(id, progress),
        definition: definitions.get(id) ?? null,
      };
    });
    return {
      id: world,
      lock: worldLockOf(world, progress),
      stars: levels.reduce((total, { stars }) => total + stars.count, 0),
      maxStars: levels.length * STARS_PER_LEVEL,
      levels,
    };
  });
}

export const isPlayable = ({ lock, definition }: MapLevel): boolean =>
  lock === null && definition !== null;

/** Onde continuar: a primeira fase aberta e não concluída; se não houver, a última aberta. */
export function suggestLevel(worlds: readonly MapWorld[]): LevelId {
  const open = worlds.flatMap(({ levels }) => levels).filter(isPlayable);
  return (open.find(({ stars }) => !stars.completion) ?? open.at(-1))?.id ?? 'forest-1';
}
