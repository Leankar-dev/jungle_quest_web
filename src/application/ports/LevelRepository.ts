import { type LevelLayout } from '@application/levels/LevelLayout';
import { type LevelId } from '@domain/shared/ids';
import { type Result } from '@domain/shared/Result';

export type LevelLoadError = 'level_not_found' | 'level_invalid';

export interface LevelRepository {
  get(id: LevelId): Promise<Result<LevelLayout, LevelLoadError>>;
}
