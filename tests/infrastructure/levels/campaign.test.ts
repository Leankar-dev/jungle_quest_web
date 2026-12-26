import { describe, expect, it } from 'vitest';
import { type LevelLayout } from '@application/levels/LevelLayout';
import { ACHIEVEMENT_IDS } from '@domain/achievements/AchievementId';
import { isLevelUnlocked } from '@domain/progress/UnlockPolicy';
import { type LevelId, LEVEL_IDS } from '@domain/shared/ids';
import { createTestGame } from '../../doubles/createTestGame';
import { loadLayout } from '../../doubles/openLevel';

type Game = ReturnType<typeof createTestGame>;

/** Cumpre o objetivo de verdade, pelos casos de uso, sem física: quem anda é o playthrough. */
async function finish(game: Game, layout: LevelLayout): Promise<void> {
  await game.play(layout.id);
  for (const item of layout.collectibles) game.collectItem.execute(item);
  const { objective } = layout;
  for (const { id } of layout.enemies) {
    if (objective.type !== 'defeat_boss') game.defeatEnemy.execute(id);
  }
  if (objective.type === 'survive') game.clock.advance(objective.seconds);
  if (objective.type === 'defeat_boss') game.reachGoal.execute('boss');
  else if (layout.exit) game.reachGoal.execute(layout.exit.kind);
  await game.settle();
}

describe('O jogo inteiro', () => {
  it('do zero à última fase, cada vitória abre a seguinte, e as 60 estrelas são possíveis', async () => {
    const layouts = await Promise.all(LEVEL_IDS.map(loadLayout));
    const game = createTestGame(undefined, undefined, layouts);
    const locked = (id: LevelId) => !isLevelUnlocked(id, game.session.progress);
    expect(LEVEL_IDS.filter((id) => !locked(id))).toEqual(['forest-1']);

    for (const layout of layouts) {
      expect(locked(layout.id), layout.id).toBe(false);
      await finish(game, layout);
      expect(game.state.current, layout.id).toBe('level_completed');
      expect(game.session.progress.starsOf(layout.id).count, layout.id).toBe(3);
    }
    expect(game.errors).toEqual([]);
    expect(game.session.progress.totalStars).toBe(60);
    expect(game.session.progress.hasAchievement('constellation')).toBe(true);

    // Só falta, talvez, a conta dos rastejantes: refazer uma fase soma.
    const nest = layouts.find(({ id }) => id === 'forest-3');
    for (let i = 0; nest && i < 10 && !game.session.progress.hasAchievement('legend'); i++) {
      await finish(game, nest);
    }
    expect([...game.session.progress.data.achievements].sort()).toEqual(
      [...ACHIEVEMENT_IDS].sort(),
    );
  });
});
