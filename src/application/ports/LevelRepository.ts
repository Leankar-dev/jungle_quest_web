import { type LevelDefinition } from '@domain/level/LevelDefinition';
import { type LevelId } from '@domain/shared/ids';
import { type Result } from '@domain/shared/Result';

export type LevelLoadError = 'level_not_found' | 'level_invalid';

export interface LevelRepository {
  get(id: LevelId): Promise<Result<LevelDefinition, LevelLoadError>>;
}
