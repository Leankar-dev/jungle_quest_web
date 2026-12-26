import { ACHIEVEMENT_IDS } from '@domain/achievements/AchievementId';
import { type LockReason } from '@domain/progress/UnlockPolicy';
import { FRAGMENTS_PER_LEVEL, type LevelDefinition } from '@domain/level/LevelDefinition';
import { type LevelResult } from '@domain/level/LevelResult';
import { type LevelRun } from '@domain/level/LevelRun';
import { type Objective } from '@domain/level/Objective';
import { MAX_HEARTS_LOST_TO_BOSS } from '@domain/level/rateStars';
import { type StarRating } from '@domain/level/StarRating';
import { type PlayerProgress } from '@domain/progress/PlayerProgress';
import { LEVEL_IDS } from '@domain/shared/ids';
import { formatTime } from './formatTime';
import { texts } from './i18n/texts';

/** Transforma dados do jogo em frases. Nenhuma regra é decidida aqui. */

export function describeLock(reason: LockReason): string {
  const { lock, levels } = texts;
  switch (reason.type) {
    case 'world':
      return lock.world(levels[reason.boss]);
    case 'level':
      return lock.level(levels[reason.level]);
    case 'stars':
      return lock.stars(reason.missing);
    case 'levels':
      return lock.levels(reason.missing.map((id) => levels[id]));
  }
}

/** O objetivo antes de jogar. */
export function describeGoal(objective: Objective): string {
  const { goal } = texts;
  switch (objective.type) {
    case 'collect_keys':
    case 'defeat_enemies':
      return goal[objective.type](objective.required);
    case 'survive':
      return goal.survive(objective.seconds);
    case 'reach_portal':
    case 'open_chest':
    case 'defeat_boss':
      return goal[objective.type]();
  }
}

type RunFacts = Pick<LevelRun, 'definition' | 'keys' | 'enemiesDefeated'>;

/** O objetivo durante a partida, com a contagem. */
export function describeObjective({ definition, keys, enemiesDefeated }: RunFacts): string {
  const { objective } = definition;
  switch (objective.type) {
    case 'collect_keys':
      return texts.objective.collect_keys(keys, objective.required);
    case 'defeat_enemies':
      return texts.objective.defeat_enemies(enemiesDefeated, objective.required);
    case 'reach_portal':
    case 'survive':
    case 'open_chest':
    case 'defeat_boss':
      return texts.objective[objective.type];
  }
}

export const STAR_KINDS = ['completion', 'exploration', 'mastery'] as const;
export type StarKind = (typeof STAR_KINDS)[number];

export interface StarLine {
  readonly kind: StarKind;
  readonly name: string;
  readonly won: boolean;
  readonly text: string;
}

const lineOf = (kind: StarKind, won: boolean, text: string): StarLine => ({
  kind,
  name: texts.stars[kind],
  won,
  text,
});

/** O que é preciso fazer para ganhar cada estrela. */
export function describeStarRules(
  { objective, targetSeconds }: LevelDefinition,
  stars: StarRating,
): readonly StarLine[] {
  const words = texts.stars;
  return [
    lineOf('completion', stars.completion, words.completionRule),
    lineOf(
      'exploration',
      stars.exploration,
      objective.type === 'defeat_boss'
        ? words.bossExplorationRule(MAX_HEARTS_LOST_TO_BOSS)
        : words.explorationRule(FRAGMENTS_PER_LEVEL),
    ),
    lineOf(
      'mastery',
      stars.mastery,
      objective.type === 'survive'
        ? words.surviveMasteryRule
        : words.masteryRule(formatTime(targetSeconds)),
    ),
  ];
}

/** Por que cada estrela veio, ou como conseguir a que faltou. */
export function describeStarResults(
  { objective, targetSeconds }: LevelDefinition,
  { stars, fragments, seconds, heartsLost }: LevelResult,
  /** O que a pessoa tem somando todas as tentativas. */
  owned: StarRating,
): readonly StarLine[] {
  const words = texts.stars;
  const total = FRAGMENTS_PER_LEVEL;
  const line = (kind: StarKind, whenWon: string, whenMissed: string): StarLine => {
    const won = stars[kind];
    const note = !won && owned[kind] ? ` ${words.alreadyYours}` : '';
    return lineOf(kind, won, won ? whenWon : whenMissed + note);
  };
  const [time, target] = [formatTime(seconds), formatTime(targetSeconds)];
  const over = Math.max(1, Math.ceil(seconds - targetSeconds));
  return [
    line('completion', words.completionWon, words.completionRule),
    objective.type === 'defeat_boss'
      ? line(
          'exploration',
          words.bossExplorationWon(heartsLost),
          words.bossExplorationMissed(heartsLost, MAX_HEARTS_LOST_TO_BOSS),
        )
      : line('exploration', words.explorationWon(total), words.explorationMissed(fragments, total)),
    objective.type === 'survive'
      ? line('mastery', words.surviveMasteryWon, words.surviveMasteryRule)
      : line('mastery', words.masteryWon(time, target), words.masteryMissed(time, target, over)),
  ];
}

export interface EndingFact {
  readonly name: string;
  readonly value: string;
}

/** Os números da tela final. */
export function describeJourney(progress: PlayerProgress): readonly EndingFact[] {
  const { facts, outOf } = texts.ending;
  const { fragments, enemiesDefeated } = progress.stats;
  const seconds = LEVEL_IDS.reduce((sum, id) => sum + (progress.bestOf(id)?.seconds ?? 0), 0);
  const levels = LEVEL_IDS.length;
  return [
    { name: facts.levels, value: outOf(progress.completedLevels, levels) },
    { name: facts.stars, value: outOf(progress.totalStars, levels * STAR_KINDS.length) },
    {
      name: facts.achievements,
      value: outOf(progress.data.achievements.size, ACHIEVEMENT_IDS.length),
    },
    { name: facts.fragments, value: String(fragments) },
    { name: facts.enemies, value: String(enemiesDefeated) },
    { name: facts.time, value: formatTime(seconds) },
  ];
}

/** "KeyW" vira "W". */
export function describeKey(code: string): string {
  const named: Readonly<Record<string, string>> = texts.keyNames;
  return named[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
}
