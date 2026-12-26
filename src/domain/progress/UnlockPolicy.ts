import { type LevelId, levelIdOf, splitLevelId, WORLD_IDS, type WorldId } from '@domain/shared/ids';
import { type PlayerProgress } from './PlayerProgress';

export const STARS_TO_UNLOCK_SPECIAL = 6;

const normalLevelsOf = (world: WorldId): readonly LevelId[] => [
  levelIdOf(world, '1'),
  levelIdOf(world, '2'),
  levelIdOf(world, '3'),
];

export function isWorldUnlocked(world: WorldId, progress: PlayerProgress): boolean {
  const previous = WORLD_IDS[WORLD_IDS.indexOf(world) - 1];
  return previous === undefined || progress.isCompleted(levelIdOf(previous, 'boss'));
}

export function isLevelUnlocked(id: LevelId, progress: PlayerProgress): boolean {
  const { world, slot } = splitLevelId(id);
  if (!isWorldUnlocked(world, progress)) return false;

  switch (slot) {
    case '1':
      return true;
    case '2':
      return progress.isCompleted(levelIdOf(world, '1'));
    case '3':
      return progress.isCompleted(levelIdOf(world, '2'));
    case 'special': {
      const stars = normalLevelsOf(world).map((level) => progress.starsOf(level).count);
      return stars.reduce((total, count) => total + count, 0) >= STARS_TO_UNLOCK_SPECIAL;
    }
    case 'boss':
      return normalLevelsOf(world).every((level) => progress.isCompleted(level));
  }
}
