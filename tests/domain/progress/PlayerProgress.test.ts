import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { LevelRun } from '@domain/level/LevelRun';
import { summarizeRun } from '@domain/level/LevelResult';
import { StarRating } from '@domain/level/StarRating';
import { Hearts } from '@domain/player/Hearts';
import { PlayerProgress } from '@domain/progress/PlayerProgress';
import { LEVEL_IDS } from '@domain/shared/ids';
import { collectFragments, portalLevel } from '../level/fixtures';
import { complete, result, stars } from './fixtures';

describe('Resultado de uma fase', () => {
  it('é montado a partir da fase concluída', () => {
    const run = collectFragments(LevelRun.start(portalLevel), 20)
      .tick(80)
      .recordDamage(1)
      .reachPortal();
    expect(summarizeRun(run, Hearts.full())).toMatchObject({
      ok: true,
      value: {
        levelId: 'forest-1',
        stars: { count: 3 },
        seconds: 80,
        heartsLost: 1,
        fragments: 20,
        enemiesDefeated: 0,
      },
    });
  });

  it('não existe para uma fase que não foi concluída', () => {
    expect(summarizeRun(LevelRun.start(portalLevel), Hearts.full())).toEqual({
      ok: false,
      error: 'level_not_completed',
    });
  });
});

describe('Progresso', () => {
  it('começa vazio', () => {
    const progress = PlayerProgress.empty();
    expect(progress.totalStars).toBe(0);
    expect(progress.isCompleted('forest-1')).toBe(false);
    expect(progress.bestOf('forest-1')).toBeUndefined();
  });

  it('soma estrelas diferentes obtidas em tentativas diferentes', () => {
    const progress = PlayerProgress.empty()
      .recordCompletion(result('forest-1', { stars: new StarRating(true, true, false) }))
      .recordCompletion(result('forest-1', { stars: new StarRating(true, false, true) }));
    expect(progress.starsOf('forest-1').count).toBe(3);
    expect(progress.totalStars).toBe(3);
  });

  it('repetir a fase com resultado pior não perde estrelas nem o melhor tempo', () => {
    const progress = PlayerProgress.empty()
      .recordCompletion(result('forest-1', { stars: stars(3), seconds: 70 }))
      .recordCompletion(result('forest-1', { stars: stars(1), seconds: 300 }));
    expect(progress.bestOf('forest-1')).toMatchObject({ stars: { count: 3 }, seconds: 70 });
  });

  it('repetir a fase mais rápido melhora o tempo', () => {
    const progress = PlayerProgress.empty()
      .recordCompletion(result('forest-1', { seconds: 100 }))
      .recordCompletion(result('forest-1', { seconds: 60 }));
    expect(progress.bestOf('forest-1')?.seconds).toBe(60);
  });

  it('acumula estatísticas de todas as tentativas, inclusive as abandonadas', () => {
    const progress = PlayerProgress.empty()
      .recordCompletion(result('forest-3', { fragments: 12, enemiesDefeated: 8 }))
      .recordAttempt({ fragments: 3, enemiesDefeated: 2 });
    expect(progress.stats).toEqual({ fragments: 15, enemiesDefeated: 10, flawlessCompletions: 0 });
    expect(progress.isCompleted('forest-3')).toBe(true);
  });

  it('conta as fases concluídas sem sofrer dano', () => {
    const progress = PlayerProgress.empty().recordCompletion(result('forest-1', { heartsLost: 0 }));
    expect(progress.stats.flawlessCompletions).toBe(1);
  });

  it('todas as fases com 3 estrelas somam 60', () => {
    expect(complete(LEVEL_IDS, 3).totalStars).toBe(60);
  });

  it('o progresso anterior não é alterado', () => {
    const before = PlayerProgress.empty();
    before.recordCompletion(result('forest-1'));
    expect(before.totalStars).toBe(0);
  });

  it('pode ser salvo e reaberto sem perder nada', () => {
    const progress = complete(['forest-1', 'forest-2'], 2).grantAchievements(['first_steps']);
    const reopened = new PlayerProgress(progress.data);
    expect(reopened).toEqual(progress);
    expect(reopened.hasAchievement('first_steps')).toBe(true);
  });

  it('propriedade: repetir fases nunca reduz estrelas', () => {
    const attempt = fc.record({
      levelId: fc.constantFrom(...LEVEL_IDS),
      exploration: fc.boolean(),
      mastery: fc.boolean(),
      seconds: fc.integer({ min: 1, max: 999 }),
    });
    fc.assert(
      fc.property(fc.array(attempt), (attempts) => {
        let progress = PlayerProgress.empty();
        for (const { levelId, exploration, mastery, seconds } of attempts) {
          const next = progress.recordCompletion(
            result(levelId, { stars: new StarRating(true, exploration, mastery), seconds }),
          );
          for (const id of LEVEL_IDS) {
            expect(next.starsOf(id).count).toBeGreaterThanOrEqual(progress.starsOf(id).count);
          }
          expect(next.totalStars).toBeGreaterThanOrEqual(progress.totalStars);
          progress = next;
        }
      }),
    );
  });
});
