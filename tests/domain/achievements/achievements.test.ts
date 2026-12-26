import { describe, expect, it } from 'vitest';
import { ACHIEVEMENT_IDS } from '@domain/achievements/AchievementId';
import {
  ACHIEVEMENTS,
  achievementStatuses,
  findNewAchievements,
} from '@domain/achievements/achievements';
import { PlayerProgress } from '@domain/progress/PlayerProgress';
import { LEVEL_IDS } from '@domain/shared/ids';
import { complete, result } from '../progress/fixtures';

const empty = PlayerProgress.empty();

describe('Conquistas', () => {
  it('são 12, todas com definição', () => {
    expect(ACHIEVEMENTS.map(({ id }) => id).sort()).toEqual([...ACHIEVEMENT_IDS].sort());
    expect(ACHIEVEMENTS).toHaveLength(12);
  });

  it('sem progresso não há conquista', () => {
    expect(findNewAchievements(empty)).toEqual([]);
  });

  it('first_steps: concluir a primeira fase', () => {
    expect(findNewAchievements(complete(['forest-1']))).toEqual(['first_steps']);
  });

  it.each([
    ['forest_guardian', 'forest-boss'],
    ['desert_walker', 'desert-boss'],
    ['frost_breaker', 'ice-boss'],
    ['fire_tamer', 'volcano-boss'],
  ] as const)('%s: derrotar o chefe em %s', (id, level) => {
    expect(findNewAchievements(complete([level]))).toContain(id);
    expect(findNewAchievements(complete(['forest-1']))).not.toContain(id);
  });

  it('star_hunter: 30 estrelas, não 29', () => {
    const with27 = complete(LEVEL_IDS.slice(0, 9), 3);
    const nextLevel = LEVEL_IDS.slice(9, 10);
    expect(findNewAchievements(complete(nextLevel, 2, with27))).not.toContain('star_hunter');
    expect(findNewAchievements(complete(nextLevel, 3, with27))).toContain('star_hunter');
  });

  it('constellation: todas as 60 estrelas', () => {
    const with57 = complete(LEVEL_IDS.slice(0, 19), 3);
    const lastLevel = LEVEL_IDS.slice(19);
    expect(findNewAchievements(complete(lastLevel, 2, with57))).not.toContain('constellation');
    expect(findNewAchievements(complete(lastLevel, 3, with57))).toContain('constellation');
  });

  it('untouchable: concluir uma fase sem sofrer dano', () => {
    const flawless = empty.recordCompletion(result('forest-1', { heartsLost: 0 }));
    expect(findNewAchievements(flawless)).toContain('untouchable');
  });

  it('speedrunner: 10 estrelas de Maestria, não 9', () => {
    expect(findNewAchievements(complete(LEVEL_IDS.slice(0, 9), 3))).not.toContain('speedrunner');
    expect(findNewAchievements(complete(LEVEL_IDS.slice(0, 10), 3))).toContain('speedrunner');
  });

  it('crawler_hunter: 50 rastejantes no total, somando tentativas', () => {
    const with49 = empty.recordAttempt({ fragments: 0, enemiesDefeated: 49 });
    expect(findNewAchievements(with49)).toEqual([]);
    const with50 = with49.recordAttempt({ fragments: 0, enemiesDefeated: 1 });
    expect(findNewAchievements(with50)).toEqual(['crawler_hunter']);
  });

  it('treasure_seeker: abrir os 4 baús das fases especiais', () => {
    const three = complete(['forest-special', 'desert-special', 'ice-special']);
    expect(findNewAchievements(three)).not.toContain('treasure_seeker');
    expect(findNewAchievements(complete(['volcano-special'], 1, three))).toContain(
      'treasure_seeker',
    );
  });

  it('legend: sai junto com a última das outras 11', () => {
    const others = ACHIEVEMENT_IDS.filter((id) => id !== 'legend' && id !== 'first_steps');
    expect(findNewAchievements(empty.grantAchievements(others))).toEqual([]);
    expect(findNewAchievements(complete(['forest-1'], 1, empty.grantAchievements(others)))).toEqual(
      ['first_steps', 'legend'],
    );
  });

  it('conquista já obtida não é anunciada de novo', () => {
    const progress = complete(['forest-1']);
    const granted = progress.grantAchievements(findNewAchievements(progress));
    expect(findNewAchievements(granted)).toEqual([]);
  });
});

describe('Progresso das conquistas', () => {
  it('mostra quanto falta, sem passar da meta', () => {
    const progress = PlayerProgress.empty().recordAttempt({ fragments: 0, enemiesDefeated: 70 });
    const hunter = achievementStatuses(progress).find(({ id }) => id === 'crawler_hunter');
    expect(hunter).toEqual({ id: 'crawler_hunter', earned: false, current: 50, goal: 50 });
  });
});
