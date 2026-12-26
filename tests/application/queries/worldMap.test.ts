import { describe, expect, it } from 'vitest';
import { buildWorldMap, suggestLevel } from '@application/queries/worldMap';
import { type LevelDefinition } from '@domain/level/LevelDefinition';
import { StarRating } from '@domain/level/StarRating';
import { PlayerProgress } from '@domain/progress/PlayerProgress';
import { levelLockOf } from '@domain/progress/UnlockPolicy';
import { LEVEL_IDS, type LevelId } from '@domain/shared/ids';
import { describeLock } from '@presentation/describe';

const definitions = new Map(
  (['forest-1', 'forest-2', 'forest-3'] as const).map((id): [LevelId, LevelDefinition] => [
    id,
    { id, objective: { type: 'reach_portal' }, targetSeconds: 60 },
  ]),
);
const progressWith = (levels: Partial<Record<LevelId, StarRating>>) =>
  new PlayerProgress({
    ...PlayerProgress.empty().data,
    levels: new Map(
      LEVEL_IDS.flatMap((id) => {
        const stars = levels[id];
        return stars ? [[id, { stars, seconds: 50 }] as const] : [];
      }),
    ),
  });
const one = new StarRating(true, false, false);
const all = new StarRating(true, true, true);
const why = (id: LevelId, progress = PlayerProgress.empty()) => {
  const lock = levelLockOf(id, progress);
  return lock && describeLock(lock);
};

describe('Motivo do bloqueio', () => {
  it('diz exatamente o que falta', () => {
    expect(why('forest-1')).toBeNull();
    expect(why('forest-2')).toBe('Conclua Primeiros Passos para abrir.');
    expect(why('desert-1')).toBe('Derrote o chefe Guardião Musgoso para abrir este mundo.');
    expect(why('forest-boss', progressWith({ 'forest-1': one }))).toBe(
      'Falta concluir Ruínas Cobertas e Ninho dos Rastejantes.',
    );
  });

  it('conta as estrelas que faltam para a fase especial', () => {
    const almost = progressWith({ 'forest-1': all, 'forest-2': new StarRating(true, true, false) });
    expect(why('forest-special', almost)).toBe('Falta 1 estrela nas fases 1, 2 e 3 deste mundo.');
    expect(why('forest-special', progressWith({ 'forest-1': all, 'forest-2': all }))).toBeNull();
  });
});

describe('Mapa', () => {
  it('soma as estrelas do mundo e marca o que ainda não foi construído', () => {
    const [forest] = buildWorldMap(progressWith({ 'forest-1': all, 'forest-2': one }), definitions);
    expect(forest).toMatchObject({ stars: 4, maxStars: 15, lock: null });
    expect(forest?.levels.map(({ definition }) => definition !== null)).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
    expect(forest?.levels[0]?.bestSeconds).toBe(50);
  });

  it('sugere a próxima fase; com tudo feito, a última que existe', () => {
    const suggest = (levels: Partial<Record<LevelId, StarRating>>) =>
      suggestLevel(buildWorldMap(progressWith(levels), definitions));
    expect(suggest({})).toBe('forest-1');
    expect(suggest({ 'forest-1': one })).toBe('forest-2');
    expect(suggest({ 'forest-1': all, 'forest-2': all, 'forest-3': all })).toBe('forest-3');
  });
});
