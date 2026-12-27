import { describe, expect, it } from 'vitest';
import { NO_INTENT } from '@application/ports/InputPort';
import { CameraRig, DEFAULT_CAMERA } from '@application/systems/player/CameraRig';
import { platformPosition } from '@application/systems/player/PlatformPath';
import { PlayerController } from '@application/systems/player/PlayerController';
import { lerpAngle } from '@application/systems/player/smoothing';
import { entityId } from '@domain/shared/ids';
import { vec3, type Vec3 } from '@domain/shared/Vec3';
import { FlatWorldPhysics } from '../../../doubles/FlatWorldPhysics';

const STEP = 1 / 60;
const FORWARD = { ...NO_INTENT, move: { x: 0, y: 1 } };
const distanceBetween = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function createPlayer() {
  const physics = new FlatWorldPhysics();
  const player = new PlayerController(physics, entityId('player'), vec3(0, 0, 0));
  const play = (seconds: number, intent = FORWARD) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) player.update(STEP, intent);
    return player.frameAt(1);
  };
  return { physics, player, play };
}

describe('PlayerController', () => {
  it('"para a frente" é para onde a câmera olha', () => {
    const straight = createPlayer().play(1);
    expect(straight.position.z).toBeLessThan(-3);
    expect(straight.position.x).toBeCloseTo(0);

    const { play } = createPlayer();
    play(STEP, { ...NO_INTENT, look: { x: Math.PI / 2, y: 0 } });
    const turned = play(1);
    expect(turned.position.x).toBeGreaterThan(3);
    expect(turned.position.z).toBeCloseTo(0);
  });

  it('desenha entre os dois últimos passos', () => {
    const { player, play } = createPlayer();
    play(1);
    const [from, middle, to] = [0, 0.5, 1].map((alpha) => player.frameAt(alpha).position.z);
    expect(from).toBeGreaterThan(to ?? NaN);
    expect(middle).toBeCloseTo(((from ?? NaN) + (to ?? NaN)) / 2);
  });

  it('caído ou comemorando não anda; ao renascer, anda', () => {
    const { player, play } = createPlayer();
    player.die();
    expect(play(0.5).position.z).toBe(0);
    player.respawn(vec3(1, 0, 1));
    expect(player.frameAt(0).position).toEqual(vec3(1, 0, 1));
    expect(play(0.5).position.z).toBeLessThan(0);
    player.celebrate();
    expect(play(1).speed).toBe(0);
  });

  it('sobe o degrau aos poucos, sem dar um tranco', () => {
    const { physics, play } = createPlayer();
    physics.stepped = 0.3;
    const before = play(STEP).position.y;
    physics.stepped = 0;
    expect(before).toBeLessThan(-0.2);
    expect(play(0.5).position.y).toBeCloseTo(0, 2);
  });

  it('o dano aparece na pose', () => {
    const { player, play } = createPlayer();
    player.hurt();
    expect(play(STEP).pose.torso.state).toBe('hurt');
  });
});

describe('Câmera', () => {
  const player = vec3(0, 0, 0);
  const createRig = () => {
    const physics = new FlatWorldPhysics();
    return { physics, rig: new CameraRig(physics, player) };
  };

  it('alcança o jogador igual a 30 e a 144 passos por segundo', () => {
    const after = (rate: number) => {
      const { rig } = createRig();
      for (let i = 0; i < rate; i++) rig.update(1 / rate / 10, vec3(5, 0, 0));
      return rig.view.position.x;
    };
    expect(after(30)).toBeCloseTo(after(144), 6);
    expect(after(30)).toBeLessThan(5);
  });

  it('aproxima na hora ao encontrar parede e se afasta aos poucos', () => {
    const { physics, rig } = createRig();
    const distance = () => distanceBetween(rig.view.position, rig.view.target);
    physics.reach = 0.25;
    rig.update(STEP, player);
    expect(distance()).toBeCloseTo(DEFAULT_CAMERA.distance / 4);
    physics.reach = 1;
    rig.update(STEP, player);
    expect(distance()).toBeLessThan(DEFAULT_CAMERA.distance / 2);
    for (let i = 0; i < 120; i++) rig.update(STEP, player);
    expect(distance()).toBeCloseTo(DEFAULT_CAMERA.distance, 1);
  });

  it('não dá a volta por cima nem por baixo', () => {
    const { rig } = createRig();
    rig.turn({ x: 0, y: -10 });
    rig.update(STEP, player);
    const above = rig.view.position.y;
    rig.turn({ x: 0, y: 10 });
    rig.update(STEP, player);
    expect(above).toBeLessThan(DEFAULT_CAMERA.height + DEFAULT_CAMERA.distance);
    expect(rig.view.position.y).toBeGreaterThan(-1);
  });

  it('respeita sensibilidade e eixo invertido', () => {
    const { rig } = createRig();
    rig.config = { ...DEFAULT_CAMERA, sensitivity: 2, invertY: true };
    const before = rig.view.position.y;
    rig.turn({ x: 0.1, y: 0.1 });
    rig.update(STEP, player);
    expect(rig.yaw).toBeCloseTo(-0.2);
    expect(rig.view.position.y).toBeGreaterThan(before);
  });

  describe('acompanhando as curvas', () => {
    const side = { ...NO_INTENT, move: { x: 1, y: 0 } };

    it('andando para a direita, vira para a direita aos poucos; para a frente, não vira', () => {
      const { player: explorer, play } = createPlayer();
      play(1);
      expect(explorer.camera.yaw).toBe(0);
      play(1, side);
      expect(explorer.camera.yaw).toBeLessThan(-0.4);
      expect(explorer.camera.yaw).toBeGreaterThan(-0.9);
      // O rumo segue a câmera: segurar a mesma tecla faz uma curva, e não uma reta.
      expect(play(1, side).position.z).toBeGreaterThan(-3);
    });

    it('vira igual a 30 e a 144 passos por segundo', () => {
      const after = (rate: number) => {
        const { rig } = createRig();
        for (let i = 0; i < rate; i++) rig.update(1 / rate, player, 1);
        return rig.yaw;
      };
      expect(after(30)).toBeCloseTo(after(144), 1);
    });

    it('espera quem acabou de mexer nela, e pode ser desligada', () => {
      const { rig } = createRig();
      rig.turn({ x: 0.1, y: 0 });
      for (let i = 0; i < 50; i++) rig.update(STEP, player, 1);
      expect(rig.yaw).toBeCloseTo(-0.1);
      for (let i = 0; i < 60; i++) rig.update(STEP, player, 1);
      expect(rig.yaw).toBeLessThan(-0.3);

      const off = createRig().rig;
      off.config = { ...DEFAULT_CAMERA, followsTurns: false };
      for (let i = 0; i < 60; i++) off.update(STEP, player, 1);
      expect(off.yaw).toBe(0);
    });
  });

  describe('diante de um chefe', () => {
    const boss = vec3(8, 0, 0);
    const settle = (rig: CameraRig, seconds = 5, look = { x: 0, y: 0 }) => {
      for (let i = 0; i < seconds * 60; i++) {
        rig.turn(look);
        rig.update(STEP, player);
      }
    };

    it('recua e se vira até os dois caberem, e depois volta', () => {
      const { rig } = createRig();
      const distance = () => distanceBetween(rig.view.position, rig.view.target);
      rig.focus = { point: boss, weight: 0.4 };
      settle(rig);
      // O chefe está em +X: a câmera passa para trás do jogador, em -X.
      expect(rig.view.position.x).toBeLessThan(-2);
      expect(rig.view.target.x).toBeCloseTo(boss.x * 0.4, 1);
      expect(distance()).toBeGreaterThan(DEFAULT_CAMERA.distance + 0.8);
      rig.focus = null;
      settle(rig);
      expect(rig.view.target.x).toBeCloseTo(0, 1);
      expect(distance()).toBeCloseTo(DEFAULT_CAMERA.distance, 1);
    });

    it('quem move a câmera manda nela', () => {
      const { rig } = createRig();
      rig.focus = { point: boss, weight: 0.4 };
      settle(rig, 2, { x: 0.0001, y: 0 });
      expect(rig.yaw).toBeCloseTo(0, 1);
    });
  });
});

describe('Contas de apoio', () => {
  it('gira pelo lado mais curto', () => {
    const degrees = Math.PI / 180;
    expect(lerpAngle(170 * degrees, -170 * degrees, 0.5)).toBeCloseTo(180 * degrees);
  });

  it('a plataforma vai, volta e fecha o ciclo', () => {
    const path = { from: vec3(0, 0, 0), to: vec3(4, 0, 0), periodSeconds: 6 };
    expect([0, 1.5, 3, 6].map((time) => platformPosition(path, time).x)).toEqual(
      [0, 2, 4, 0].map((x) => expect.closeTo(x) as number),
    );
  });
});
