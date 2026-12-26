import { describe, expect, it, vi } from 'vitest';
import { LAUNCHER, PROJECTILE } from '@application/systems/combat/combatConfig';
import {
  axeArea,
  crawlerBody,
  isStomp,
  touches,
  touchesPlayer,
} from '@application/systems/combat/hitAreas';
import { Launcher } from '@application/systems/combat/Launcher';
import { angleBetween, canSee } from '@application/systems/combat/perception';
import { ProjectilePool } from '@application/systems/combat/ProjectilePool';
import { Strike } from '@application/systems/combat/Strike';
import { entityId } from '@domain/shared/ids';
import { vec3 } from '@domain/shared/Vec3';
import { FlatWorldPhysics } from '../../../doubles/FlatWorldPhysics';

const STEP = 1 / 60;
const A = entityId('a');
const B = entityId('b');

describe('Strike', () => {
  it('cada golpe acerta cada alvo uma só vez; o golpe seguinte acerta de novo', () => {
    const strike = new Strike();
    expect([strike.hits(1, A), strike.hits(1, A), strike.hits(1, B)]).toEqual([true, false, true]);
    expect([strike.hits(2, A), strike.hits(2, A)]).toEqual([true, false]);
  });
});

describe('Áreas de golpe', () => {
  it('o machado alcança quem está à frente, não quem está atrás', () => {
    const area = axeArea(vec3(0, 0, 0), 0);
    expect(touches(area, crawlerBody(vec3(0, 0, 1.8)))).toBe(true);
    expect(touches(area, crawlerBody(vec3(0, 0, 2.3)))).toBe(false);
    expect(touches(area, crawlerBody(vec3(0, 0, -0.8)))).toBe(false);
  });

  it('um golpe rasteiro passa por baixo de quem pulou', () => {
    const area = { center: vec3(0, 0.4, 0), radius: 0.45 };
    expect(touchesPlayer(area, vec3(0.5, 0, 0))).toBe(true);
    expect(touchesPlayer(area, vec3(0.5, 1, 0))).toBe(false);
    expect(touchesPlayer(area, vec3(0.9, 0, 0))).toBe(false);
  });

  it('pulo na cabeça: só caindo e vindo de cima', () => {
    const enemy = vec3(0, 0, 0);
    const [above, landed] = [vec3(0, 0.9, 0), vec3(0, 0.7, 0)];
    expect(isStomp(enemy, above, landed, -5)).toBe(true);
    expect(isStomp(enemy, landed, above, 5)).toBe(false);
    // De lado, no chão ou caindo ao lado dele.
    expect(isStomp(enemy, vec3(0.7, 0.1, 0), vec3(0.6, 0, 0), -5)).toBe(false);
    expect(isStomp(enemy, vec3(1.2, 0.9, 0), vec3(1.2, 0.7, 0), -5)).toBe(false);
  });

  it('nem na queda mais rápida o pulo atravessa o inimigo sem contar', () => {
    const drop = 20 * STEP;
    for (let start = 0.76; start < 1.2; start += 0.01) {
      let [before, y, hits] = [start, start - drop, 0];
      while (before > 0) {
        if (isStomp(vec3(0, 0, 0), vec3(0, before, 0), vec3(0, y, 0), -20)) hits++;
        [before, y] = [y, y - drop];
      }
      expect(hits).toBeGreaterThan(0);
    }
  });
});

describe('Percepção', () => {
  const physics = new FlatWorldPhysics();
  const eye = vec3(0, 0, 0);

  it('enxerga até 8 m, em um cone de 120°', () => {
    expect(canSee(physics, eye, 0, vec3(0, 0, 7.9))).toBe(true);
    expect(canSee(physics, eye, 0, vec3(0, 0, 8.1))).toBe(false);
    const at = (degrees: number) => {
      const angle = (degrees * Math.PI) / 180;
      return canSee(physics, eye, 0, vec3(Math.sin(angle) * 5, 0, Math.cos(angle) * 5));
    };
    expect([at(58), at(-58), at(62), at(-62), at(180)]).toEqual([true, true, false, false, false]);
  });

  it('uma parede no meio esconde o jogador', () => {
    physics.reach = 0.5;
    expect(canSee(physics, eye, 0, vec3(0, 0, 4))).toBe(false);
    physics.reach = 1;
  });

  it('mede ângulos pelo lado mais curto', () => {
    expect(angleBetween(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2);
  });
});

describe('ProjectilePool', () => {
  const never = () => false;

  it('não cresce: lotado, reaproveita o mais antigo', () => {
    const pool = new ProjectilePool(3);
    const items = [...pool.items];
    for (let i = 0; i < 50; i++) pool.launch(vec3(i, 0, 0), 0);
    expect(pool.items).toEqual(items);
    expect(pool.items).toHaveLength(3);
    expect(pool.items.map(({ position }) => position.x).sort()).toEqual([47, 48, 49]);
    expect(new Set([...items, ...pool.items]).size).toBe(3);
  });

  it('voa para a frente e some no fim do tempo, na parede ou no jogador', () => {
    const physics = new FlatWorldPhysics();
    const pool = new ProjectilePool(1);
    const burst = vi.fn();
    const [stone] = pool.items;
    if (!stone) throw new Error('sem projétil');

    pool.launch(vec3(0, 1, 0), Math.PI / 2);
    pool.update(0.5, physics, never, burst);
    expect(stone.position.x).toBeCloseTo(PROJECTILE.speed / 2);
    expect(stone.active).toBe(true);
    pool.update(PROJECTILE.lifeSeconds, physics, never, burst);
    expect(stone.active).toBe(false);

    physics.reach = 0.4;
    pool.launch(vec3(0, 1, 0), 0);
    pool.update(STEP, physics, never, burst);
    physics.reach = 1;
    pool.launch(vec3(0, 1, 0), 0);
    pool.update(STEP, physics, () => true, burst);
    expect(burst).toHaveBeenCalledTimes(3);

    // Parado, o pool não avisa de novo.
    pool.update(STEP, physics, () => true, burst);
    expect(burst).toHaveBeenCalledTimes(3);
  });
});

describe('Launcher', () => {
  it('sempre avisa antes de atirar, no mesmo ritmo', () => {
    const launcher = new Launcher({
      id: A,
      kind: 'launcher',
      position: vec3(0, 0, 0),
      turnDegrees: 90,
      intervalSeconds: 2,
    });
    expect(launcher.muzzle.x).toBeGreaterThan(LAUNCHER.size / 2);
    const log: string[] = [];
    for (let i = 1; i <= 245; i++) {
      const action = launcher.update(STEP);
      if (action) log.push(`${action}@${(i * STEP).toFixed(1)}`);
    }
    expect(log).toEqual(['warn@1.2', 'fire@2.0', 'warn@3.2', 'fire@4.0']);
  });
});
