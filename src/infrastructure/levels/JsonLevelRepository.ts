import { type LevelIssue, type LevelLayout } from '@application/levels/LevelLayout';
import { type LevelLoadError, type LevelRepository } from '@application/ports/LevelRepository';
import { LEVEL_IDS, type LevelId } from '@domain/shared/ids';
import { err, type Result } from '@domain/shared/Result';
import { parseLevel } from './parseLevel';

/** Um arquivo por fase, baixado só quando ela é aberta. Fase nova = JSON novo nesta pasta. */
const LEVEL_FILES: Readonly<Record<string, () => Promise<unknown>>> = import.meta.glob(
  './data/*.json',
  { import: 'default' },
);

const levelPath = (id: LevelId): string => `./data/${id}.json`;

export class JsonLevelRepository implements LevelRepository {
  constructor(
    private readonly onInvalid: (id: LevelId, issues: readonly LevelIssue[]) => void,
    private readonly files = LEVEL_FILES,
  ) {}

  /** As fases que já têm arquivo, na ordem do jogo. */
  get available(): readonly LevelId[] {
    return LEVEL_IDS.filter((id) => levelPath(id) in this.files);
  }

  async get(id: LevelId): Promise<Result<LevelLayout, LevelLoadError>> {
    const load = this.files[levelPath(id)];
    if (!load) return err('level_not_found');
    const level = parseLevel(await load());
    if (level.ok) return level;
    this.onInvalid(id, level.error);
    return err('level_invalid');
  }
}
