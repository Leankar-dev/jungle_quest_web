import { type LevelId, levelIdOf, splitLevelId, WORLD_IDS, type WorldId } from '@domain/shared/ids';
import { type PlayerProgress } from './PlayerProgress';

export const STARS_TO_UNLOCK_SPECIAL = 6;

const normalLevelsOf = (world: WorldId): readonly LevelId[] => [
  levelIdOf(world, '1'),
  levelIdOf(world, '2'),
  levelIdOf(world, '3'),
];

/** O que falta para abrir. Um cadeado sem motivo só frustra. */
export type LockReason =
  | { readonly type: 'world'; readonly boss: LevelId }
  | { readonly type: 'level'; readonly level: LevelId }
  | { readonly type: 'stars'; readonly missing: number }
  | { readonly type: 'levels'; readonly missing: readonly LevelId[] };

export function worldLockOf(world: WorldId, progress: PlayerProgress): LockReason | null {
  const previous = WORLD_IDS[WORLD_IDS.indexOf(world) - 1];
  if (previous === undefined) return null;
  const boss = levelIdOf(previous, 'boss');
  return progress.isCompleted(boss) ? null : { type: 'world', boss };
}

/** Nulo quando a fase está aberta. */
export function levelLockOf(id: LevelId, progress: PlayerProgress): LockReason | null {
  const { world, slot } = splitLevelId(id);
  const worldLock = worldLockOf(world, progress);
  if (worldLock) return worldLock;

  const after = (level: LevelId): LockReason | null =>
    progress.isCompleted(level) ? null : { type: 'level', level };
  switch (slot) {
    case '1':
      return null;
    case '2':
      return after(levelIdOf(world, '1'));
    case '3':
      return after(levelIdOf(world, '2'));
    case 'special': {
      const stars = normalLevelsOf(world).map((level) => progress.starsOf(level).count);
      const missing = STARS_TO_UNLOCK_SPECIAL - stars.reduce((total, count) => total + count, 0);
      return missing > 0 ? { type: 'stars', missing } : null;
    }
    case 'boss': {
      const missing = normalLevelsOf(world).filter((level) => !progress.isCompleted(level));
      return missing.length > 0 ? { type: 'levels', missing } : null;
    }
  }
}

export const isWorldUnlocked = (world: WorldId, progress: PlayerProgress): boolean =>
  worldLockOf(world, progress) === null;

export const isLevelUnlocked = (id: LevelId, progress: PlayerProgress): boolean =>
  levelLockOf(id, progress) === null;
