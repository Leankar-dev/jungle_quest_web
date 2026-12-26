import { describe, expect, it } from 'vitest';
import { PlayerProgress } from '@domain/progress/PlayerProgress';
import { isLevelUnlocked, isWorldUnlocked } from '@domain/progress/UnlockPolicy';
import { LEVEL_IDS } from '@domain/shared/ids';
import { complete } from './fixtures';

const forest = ['forest-1', 'forest-2', 'forest-3'] as const;

describe('Desbloqueio', () => {
  it('no começo só a primeira fase está aberta', () => {
    const progress = PlayerProgress.empty();
    expect(LEVEL_IDS.filter((id) => isLevelUnlocked(id, progress))).toEqual(['forest-1']);
  });

  it('fases normais abrem em sequência', () => {
    const progress = complete(['forest-1']);
    expect(isLevelUnlocked('forest-2', progress)).toBe(true);
    expect(isLevelUnlocked('forest-3', progress)).toBe(false);
  });

  it('a especial continua fechada com 5 das 9 estrelas', () => {
    const progress = complete(['forest-2'], 2, complete(['forest-1'], 3));
    expect(progress.totalStars).toBe(5);
    expect(isLevelUnlocked('forest-special', progress)).toBe(false);
  });

  it('a especial abre com 6 das 9 estrelas', () => {
    expect(isLevelUnlocked('forest-special', complete(['forest-1', 'forest-2'], 3))).toBe(true);
  });

  it('só as estrelas das fases normais contam para a especial', () => {
    const progress = complete(['forest-boss'], 3, complete(forest, 1));
    expect(progress.totalStars).toBe(6);
    expect(isLevelUnlocked('forest-special', progress)).toBe(false);
  });

  it('o chefe abre com as 3 fases normais concluídas, mesmo com 1 estrela em cada', () => {
    expect(isLevelUnlocked('forest-boss', complete(['forest-1', 'forest-2'], 3))).toBe(false);
    expect(isLevelUnlocked('forest-boss', complete(forest))).toBe(true);
  });

  it('o próximo mundo abre ao derrotar o chefe, sem precisar da especial', () => {
    const beforeBoss = complete(forest, 3);
    expect(isWorldUnlocked('desert', beforeBoss)).toBe(false);

    const afterBoss = complete(['forest-boss'], 1, beforeBoss);
    expect(isWorldUnlocked('desert', afterBoss)).toBe(true);
    expect(isLevelUnlocked('desert-1', afterBoss)).toBe(true);
    expect(isWorldUnlocked('ice', afterBoss)).toBe(false);
  });
});
