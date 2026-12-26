import { describe, expect, it } from 'vitest';
import { type CrawlerState } from '@application/systems/combat/CrawlerBrain';
import { CameraShake } from '@application/systems/player/CameraShake';
import { CameraRig, DEFAULT_CAMERA } from '@application/systems/player/CameraRig';
import { vec3 } from '@domain/shared/Vec3';
import { crawlerPose } from '@infrastructure/rendering/characters/crawlerPose';
import { FlatWorldPhysics } from '../../doubles/FlatWorldPhysics';
import { type Burst, ParticlePool } from '@infrastructure/rendering/effects/ParticlePool';

const BURST: Burst = {
  count: 10,
  speed: 2,
  lift: 0,
  gravity: 0,
  seconds: 0.5,
  size: [1, 0],
  color: [1, 1, 1],
};

describe('ParticlePool', () => {
  it('não cresce, e as partículas somem no fim do tempo', () => {
    const pool = new ParticlePool(32, () => 0.5);
    const { origins } = pool;
    for (let i = 0; i < 100; i++) pool.emit(BURST, vec3(0, 0, 0));
    expect(pool.activeCount).toBe(32);
    expect(pool.origins).toBe(origins);
    expect(origins).toHaveLength(32 * 3);
    pool.now += 0.25;
    expect(pool.isEmpty).toBe(false);
    pool.now += 0.3;
    expect(pool.activeCount).toBe(0);
    expect(pool.isEmpty).toBe(true);
  });

  it('na qualidade baixa solta menos, mas nunca nenhuma', () => {
    const pool = new ParticlePool(32, () => 0.5);
    pool.density = 0.35;
    pool.emit(BURST, vec3(0, 0, 0));
    expect(pool.activeCount).toBe(4);
    pool.emit({ ...BURST, count: 1 }, vec3(0, 0, 0));
    expect(pool.activeCount).toBe(5);
  });
});

describe('crawlerPose', () => {
  const pose = (state: CrawlerState, secondsInState: number, speed = 0) =>
    crawlerPose({ position: vec3(0, 0, 0), facing: 0, state, secondsInState, speed, emerged: 1 });

  it('o clipe do bote segue a simulação: recolhe até 0,28 s e acerta em 0,40 s', () => {
    expect(pose('windup', 0.14)).toMatchObject({ clip: 'attack', timeScale: 0 });
    expect(pose('windup', 0.28).time).toBeCloseTo(0.28);
    expect(pose('lunge', 0.12).time).toBeCloseTo(0.4);
    expect(pose('recover', 0.1).clip).toBe('attack');
    expect(pose('recover', 0.5).clip).toBe('idle');
  });

  it('os passos acompanham a velocidade', () => {
    expect(pose('patrol', 1, 1.4)).toMatchObject({ clip: 'walk', timeScale: 1 });
    expect(pose('chase', 1, 2.8).timeScale).toBeCloseTo(2);
    expect(pose('patrol', 1).clip).toBe('idle');
    expect(pose('hurt', 0.1, 4).clip).toBe('idle');
    expect(pose('dead', 0.7)).toMatchObject({ clip: 'death', time: 0.7 });
  });
});

describe('CameraShake', () => {
  it.each([true, false])('na câmera, obedece à opção (ligado: %s)', (shakeEnabled) => {
    const rig = new CameraRig(new FlatWorldPhysics(), vec3(0, 0, 0));
    rig.config = { ...DEFAULT_CAMERA, shakeEnabled };
    rig.update(1 / 60, vec3(0, 0, 0));
    const { x } = rig.view.position;
    rig.shake(1);
    rig.update(1 / 60, vec3(0, 0, 0));
    expect(rig.view.position.x !== x).toBe(shakeEnabled);
  });

  it('é leve, e para sozinho', () => {
    const shake = new CameraShake();
    expect(shake.next(1 / 60)).toBeNull();
    for (let i = 0; i < 10; i++) shake.add(1);
    let steps = 0;
    for (let offset = shake.next(1 / 60); offset; offset = shake.next(1 / 60)) {
      expect(
        Math.max(...Object.values(offset).map((value) => Math.abs(Number(value)))),
      ).toBeLessThan(0.07);
      steps++;
    }
    expect(steps).toBeGreaterThan(5);
    expect(steps).toBeLessThan(40);
  });
});
