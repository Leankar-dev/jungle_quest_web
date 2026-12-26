import { describe, expect, it } from 'vitest';
import { type LavaSettings, type WindSettings } from '@application/levels/LevelLayout';
import { CollapsingPlatform } from '@application/systems/world/CollapsingPlatform';
import { Icicle } from '@application/systems/world/Icicle';
import { LavaTide, TIDE } from '@application/systems/world/LavaTide';
import { gustAt } from '@application/systems/world/wind';
import { entityId } from '@domain/shared/ids';
import { vec3 } from '@domain/shared/Vec3';

const STEP = 1 / 60;

/** Roda até a condição valer e devolve quanto tempo levou. */
function secondsUntil(isDone: () => boolean, update: () => void): number {
  let steps = 0;
  while (!isDone() && steps < 60 * 30) {
    update();
    steps++;
  }
  return steps * STEP;
}

describe('Vento', () => {
  const wind: WindSettings = { turnDegrees: 0, speed: 2, calmSeconds: 4, gustSeconds: 2 };

  it('avisa por 1 s antes de soprar', () => {
    expect(gustAt(wind, 3.9).phase).toBe('calm');
    expect(gustAt(wind, 4).phase).toBe('warning');
    expect(gustAt(wind, 4.99).phase).toBe('warning');
    expect(gustAt(wind, 5).phase).toBe('gust');
  });

  it('cresce e diminui sem tranco, e recomeça no mesmo ritmo', () => {
    expect(gustAt(wind, 5).strength).toBe(0);
    expect(gustAt(wind, 6).strength).toBe(1);
    expect(gustAt(wind, 6.95).strength).toBeCloseTo(1 / 6);
    expect(gustAt(wind, 7).phase).toBe('calm');
    expect(gustAt(wind, 6 + 7 * 3).strength).toBe(1);
  });
});

describe('Plataforma que desaba', () => {
  const create = () =>
    new CollapsingPlatform({
      id: entityId('slab'),
      model: 'platform_small',
      position: vec3(0, 1, 0),
      size: vec3(2, 0.5, 2),
      path: null,
      collapses: true,
    });

  it('sem toque, fica no lugar', () => {
    const slab = create();
    for (let i = 0; i < 600; i++) slab.update(STEP, false);
    expect(slab.phase).toBe('steady');
  });

  it('cai 0,8 s após o toque, mesmo que o jogador saia, e volta 4 s depois', () => {
    const slab = create();
    slab.update(STEP, true);
    const update = () => slab.update(STEP, false);
    expect(slab.phase).toBe('shaking');
    expect(secondsUntil(() => slab.phase === 'gone', update)).toBeCloseTo(0.8);
    expect(secondsUntil(() => slab.phase === 'steady', update)).toBeCloseTo(4);
  });

  it('sente a ponta do pé, mas não quem passa por cima no ar', () => {
    const slab = create();
    expect(slab.holds(vec3(1.2, 1, 0))).toBe(true);
    expect(slab.holds(vec3(1.5, 1, 0))).toBe(false);
    expect(slab.holds(vec3(0, 1.6, 0))).toBe(false);
  });
});

describe('Lava', () => {
  const rising: LavaSettings = { level: -5, rise: { to: 10, speed: 0.5, delaySeconds: 3 } };

  it('parada, não muda de altura', () => {
    const tide = new LavaTide({ level: -5, rise: null });
    for (let i = 0; i < 600; i++) tide.update(STEP);
    tide.retreatFrom(-20);
    expect(tide.height).toBe(-5);
  });

  it('espera, sobe no ritmo combinado e para no limite', () => {
    const tide = new LavaTide(rising);
    for (let i = 0; i < 60 * 2.9; i++) tide.update(STEP);
    expect(tide.height).toBe(-5);
    for (let i = 0; i < 60 * 4.1; i++) tide.update(STEP);
    expect(tide.height).toBeCloseTo(-3, 1);
    expect(tide.heightAt(0)).toBeLessThan(tide.heightAt(1));
    for (let i = 0; i < 60 * 60; i++) tide.update(STEP);
    expect(tide.height).toBe(10);
  });

  it('depois de um erro, recua e espera, mas nunca abaixo do nível inicial', () => {
    const tide = new LavaTide(rising);
    for (let i = 0; i < 60 * 60; i++) tide.update(STEP);
    tide.retreatFrom(8);
    expect(tide.height).toBe(8 - TIDE.mercyMeters);
    for (let i = 0; i < 60 * (TIDE.mercySeconds - 0.1); i++) tide.update(STEP);
    expect(tide.height).toBe(8 - TIDE.mercyMeters);
    tide.retreatFrom(-4);
    expect(tide.height).toBe(-5);
  });
});

describe('Estalactite', () => {
  const create = () =>
    new Icicle({ id: entityId('icicle'), kind: 'icicle', position: vec3(0, 6, 0) }, 0);

  it('só treme com alguém embaixo, e o aviso dura 0,7 s', () => {
    const icicle = create();
    const under = vec3(1, 0, 0);
    icicle.update(STEP, vec3(2, 0, 0));
    icicle.update(STEP, null);
    expect(icicle.phase).toBe('hanging');
    icicle.update(STEP, under);
    expect(icicle.phase).toBe('shaking');
    const warning = secondsUntil(
      () => icicle.phase === 'falling',
      () => icicle.update(STEP, under),
    );
    expect(warning).toBeCloseTo(0.7);
  });

  it('caindo, fere quem ficou; quem saiu escapa. Depois quebra e volta a crescer', () => {
    const icicle = create();
    const hitsBody = (x: number) => icicle.hits(vec3(x, 0, 0), 1.8, 0.3);
    icicle.update(STEP, vec3(0, 0, 0));
    expect(hitsBody(0)).toBe(false);
    const update = () => icicle.update(STEP, null);
    secondsUntil(() => hitsBody(0), update);
    expect(icicle.phase).toBe('falling');
    expect(hitsBody(1.2)).toBe(false);
    secondsUntil(() => icicle.phase === 'broken', update);
    expect(icicle.tipY).toBeCloseTo(0);
    expect(hitsBody(0)).toBe(false);
    expect(secondsUntil(() => icicle.phase === 'hanging', update)).toBeCloseTo(6);
    expect(icicle.drop).toBe(0);
  });
});
