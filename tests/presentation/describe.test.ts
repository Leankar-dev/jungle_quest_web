import { describe, expect, it } from 'vitest';
import { type LevelResult } from '@domain/level/LevelResult';
import { type Objective } from '@domain/level/Objective';
import { StarRating } from '@domain/level/StarRating';
import { PlayerProgress } from '@domain/progress/PlayerProgress';
import {
  describeJourney,
  describeKey,
  describeStarResults,
  describeStarRules,
} from '@presentation/describe';
import { texts } from '@presentation/i18n/texts';
import { LEVEL_IDS } from '@domain/shared/ids';
import { JsonLevelRepository } from '@infrastructure/levels/JsonLevelRepository';

const level = (objective: Objective) => ({ id: 'forest-1', objective, targetSeconds: 90 }) as const;
const result = (change: Partial<LevelResult> = {}): LevelResult => ({
  levelId: 'forest-1',
  stars: new StarRating(true, false, false),
  seconds: 101.2,
  heartsLost: 3,
  fragments: 14,
  enemiesDefeated: 0,
  ...change,
});

describe('Estrelas em palavras', () => {
  it('a que faltou explica como conseguir', () => {
    const lines = describeStarResults(level({ type: 'reach_portal' }), result(), StarRating.NONE);
    expect(lines.map(({ won }) => won)).toEqual([true, false, false]);
    expect(lines[1]?.text).toBe('Você achou 14 de 20. Faltaram 6: procure fora do caminho.');
    expect(lines[2]?.text).toBe('Seu tempo: 1:41. Corte 12 segundos para bater a meta de 1:30.');
  });

  it('lembra a estrela já ganha em outra tentativa', () => {
    const owned = new StarRating(true, true, false);
    const lines = describeStarResults(level({ type: 'reach_portal' }), result(), owned);
    expect(lines[1]?.text).toContain('Você já tem esta estrela');
    expect(lines[2]?.text).not.toContain('Você já tem');
  });

  it('chefe e sobrevivência têm condições próprias', () => {
    const rules = (objective: Objective) =>
      describeStarRules(level(objective), StarRating.NONE).map(({ text }) => text);
    expect(rules({ type: 'defeat_boss' })[1]).toBe('Perca no máximo 1 coração.');
    expect(rules({ type: 'survive', seconds: 90 })[2]).toContain('corações cheios');
  });

  it('o nome da fase é o mesmo no mapa e no arquivo', async () => {
    const levels = new JsonLevelRepository(() => undefined);
    for (const id of levels.available) {
      const loaded = await levels.get(id);
      expect(loaded.ok && loaded.value.name).toBe(texts.levels[id]);
    }
    expect(Object.keys(texts.levels).toSorted()).toEqual([...LEVEL_IDS].toSorted());
  });

  it('teclas aparecem pelo nome', () => {
    expect(['KeyW', 'Digit1', 'Space', 'Numpad4'].map(describeKey)).toEqual([
      'W',
      '1',
      'Espaço',
      'Num 4',
    ]);
  });
});

describe('Os números da jornada', () => {
  it('soma os melhores tempos e conta o que falta', () => {
    const progress = PlayerProgress.empty()
      .recordCompletion(result({ seconds: 80, enemiesDefeated: 3 }))
      .recordCompletion(result({ levelId: 'volcano-boss', seconds: 100, fragments: 0 }))
      .grantAchievements(['first_steps']);
    expect(describeJourney(progress).map(({ value }) => value)).toEqual([
      '2 de 20',
      '2 de 60',
      '1 de 12',
      '14',
      '3',
      '3:00',
    ]);
  });
});
