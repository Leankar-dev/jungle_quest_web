import { type LevelRepository, type LevelLoadError } from '@application/ports/LevelRepository';
import { type LevelDefinition } from '@domain/level/LevelDefinition';
import { type LevelId } from '@domain/shared/ids';
import { err, ok, type Result } from '@domain/shared/Result';

export class FakeLevelRepository implements LevelRepository {
  crash: Error | null = null;

  constructor(private readonly levels: readonly LevelDefinition[]) {}

  get(id: LevelId): Promise<Result<LevelDefinition, LevelLoadError>> {
    if (this.crash) return Promise.reject(this.crash);
    const level = this.levels.find((candidate) => candidate.id === id);
    return Promise.resolve(level ? ok(level) : err('level_not_found'));
  }
}
