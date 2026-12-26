import { describe, expect, it } from 'vitest';
import { LevelRun } from '@domain/level/LevelRun';
import { rateStars } from '@domain/level/rateStars';
import { StarRating } from '@domain/level/StarRating';
import { Hearts } from '@domain/player/Hearts';
import { bossLevel, collectFragments, portalLevel, survivalLevel } from './fixtures';

const full = Hearts.full();
const rate = (run: LevelRun, hearts = full) => rateStars(run, hearts);

describe('Estrelas em fase normal ou especial', () => {
  const run = LevelRun.start(portalLevel);

  it('fase não concluída não dá estrela', () => {
    expect(rate(collectFragments(run, 20)).count).toBe(0);
  });

  it('só concluir, devagar e sem fragmentos, dá a de Conclusão', () => {
    expect(rate(run.tick(91).reachPortal())).toMatchObject({
      completion: true,
      exploration: false,
      mastery: false,
      count: 1,
    });
  });

  it('Exploração exige os 20 fragmentos', () => {
    expect(rate(collectFragments(run, 19).reachPortal()).exploration).toBe(false);
    expect(rate(collectFragments(run, 20).reachPortal()).exploration).toBe(true);
  });

  it('Maestria vale até exatamente a meta de tempo', () => {
    expect(rate(run.tick(90).reachPortal()).mastery).toBe(true);
    expect(rate(run.tick(90.01).reachPortal()).mastery).toBe(false);
  });

  it('Exploração e Maestria são independentes', () => {
    const slowButComplete = collectFragments(run, 20).tick(200).reachPortal();
    expect(rate(slowButComplete)).toMatchObject({ exploration: true, mastery: false });
    expect(rate(run.tick(10).reachPortal())).toMatchObject({ exploration: false, mastery: true });
  });
});

describe('Estrelas em fase de chefe', () => {
  const run = LevelRun.start(bossLevel);

  it('Exploração permite perder no máximo 1 coração, sem exigir fragmentos', () => {
    expect(rate(run.recordDamage(1).defeatBoss()).exploration).toBe(true);
    expect(rate(run.recordDamage(2).defeatBoss()).exploration).toBe(false);
  });

  it('Maestria exige vencer dentro da meta', () => {
    expect(rate(run.tick(150).defeatBoss()).mastery).toBe(true);
    expect(rate(run.tick(151).defeatBoss()).mastery).toBe(false);
  });
});

describe('Estrelas em fase de sobrevivência', () => {
  const survived = LevelRun.start(survivalLevel).tick(90);

  it('Maestria exige terminar com os 3 corações, não um tempo', () => {
    expect(rate(survived).mastery).toBe(true);
    expect(rate(survived, full.damage(1)).mastery).toBe(false);
  });

  it('Maestria exige não perder vida, mesmo renascendo com os corações cheios', () => {
    const run = LevelRun.start(survivalLevel).recordLifeLost().tick(90);
    expect(rate(run)).toMatchObject({ completion: true, mastery: false });
  });

  it('Maestria não depende de o último quadro passar um pouco dos 90 s', () => {
    expect(rate(LevelRun.start(survivalLevel).tick(90.016)).mastery).toBe(true);
  });
});

describe('Combinação de tentativas', () => {
  it('junta estrelas obtidas em tentativas diferentes', () => {
    const explored = new StarRating(true, true, false);
    const mastered = new StarRating(true, false, true);
    expect(explored.merge(mastered).count).toBe(3);
  });
});
