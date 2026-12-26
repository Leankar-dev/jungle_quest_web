import { ACHIEVEMENT_IDS, type AchievementId } from '@domain/achievements/AchievementId';
import { StarRating } from '@domain/level/StarRating';
import {
  type LevelBest,
  PlayerProgress,
  type ProgressStats,
} from '@domain/progress/PlayerProgress';
import { type LevelId, parseLevelId } from '@domain/shared/ids';
import { err, ok, type Result } from '@domain/shared/Result';

type Fields = Readonly<Record<string, unknown>>;

/** Converte os dados de uma versão para a seguinte. */
export type Migration = (old: Fields) => Fields;

/**
 * A posição define a versão: MIGRATIONS[0] leva da 1 para a 2, MIGRATIONS[1] da 2 para a 3.
 * Mudou o formato? Acrescente uma no fim e nunca altere as antigas.
 */
const MIGRATIONS: readonly Migration[] = [];

/** O que vai para o disco: só dados simples. Fase presente em `levels` é fase concluída. */
export interface SaveFile {
  readonly version: number;
  readonly savedAt: number;
  readonly levels: Readonly<
    Record<string, { exploration: boolean; mastery: boolean; seconds: number }>
  >;
  readonly stats: ProgressStats;
  readonly achievements: readonly AchievementId[];
}

export type DecodeError = 'corrupted' | 'newer_version';

export function encodeSave(progress: PlayerProgress, savedAt: number): SaveFile {
  const levels = [...progress.data.levels].map(([id, { stars, seconds }]) => [
    id,
    { exploration: stars.exploration, mastery: stars.mastery, seconds },
  ]);
  return {
    version: MIGRATIONS.length + 1,
    savedAt,
    levels: Object.fromEntries(levels) as SaveFile['levels'],
    stats: { ...progress.stats },
    achievements: [...progress.data.achievements],
  };
}

/** Desconfia de tudo: o jogador, uma extensão ou uma versão antiga podem ter mexido nos dados. */
export function decodeSave(
  raw: unknown,
  migrations: readonly Migration[] = MIGRATIONS,
): Result<PlayerProgress, DecodeError> {
  try {
    const save = asFields(raw);
    const version = asCount(save.version);
    if (version > migrations.length + 1) return err('newer_version');
    if (version < 1) return err('corrupted');
    const current = migrations.slice(version - 1).reduce((data, migrate) => migrate(data), save);
    return ok(
      new PlayerProgress({
        levels: readLevels(current.levels),
        stats: readStats(current.stats),
        achievements: readAchievements(current.achievements),
      }),
    );
  } catch {
    // Qualquer falha de leitura tem o mesmo tratamento: guardar a cópia e recomeçar.
    return err('corrupted');
  }
}

function readLevels(value: unknown): ReadonlyMap<LevelId, LevelBest> {
  const levels = new Map<LevelId, LevelBest>();
  for (const [key, entry] of Object.entries(asFields(value))) {
    const id = parseLevelId(key);
    if (!id.ok) throw new TypeError(`fase desconhecida: ${key}`);
    const best = asFields(entry);
    levels.set(id.value, {
      stars: new StarRating(true, asBoolean(best.exploration), asBoolean(best.mastery)),
      seconds: asSeconds(best.seconds),
    });
  }
  return levels;
}

function readStats(value: unknown): ProgressStats {
  const stats = asFields(value);
  return {
    fragments: asCount(stats.fragments),
    enemiesDefeated: asCount(stats.enemiesDefeated),
    flawlessCompletions: asCount(stats.flawlessCompletions),
  };
}

function readAchievements(value: unknown): ReadonlySet<AchievementId> {
  if (!Array.isArray(value)) throw new TypeError('conquistas não são uma lista');
  return new Set(
    value.map((item: unknown) => {
      const id = ACHIEVEMENT_IDS.find((candidate) => candidate === item);
      if (!id) throw new TypeError('conquista desconhecida');
      return id;
    }),
  );
}

function asFields(value: unknown): Fields {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('não é um objeto');
  }
  return value as Fields;
}

function asCount(value: unknown): number {
  const count = asSeconds(value);
  if (!Number.isInteger(count)) throw new TypeError('não é um inteiro');
  return count;
}

function asSeconds(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new TypeError('não é um número válido');
  }
  return value;
}

function asBoolean(value: unknown): boolean {
  if (typeof value !== 'boolean') throw new TypeError('não é verdadeiro ou falso');
  return value;
}
