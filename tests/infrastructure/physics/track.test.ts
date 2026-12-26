import { afterEach, describe, expect, it } from 'vitest';
import { platformPosition } from '@application/systems/player/PlatformPath';
import { type MotorCommand, PlayerMotor } from '@application/systems/player/PlayerMotor';
import { entityId } from '@domain/shared/ids';
import { vec3, type Vec3 } from '@domain/shared/Vec3';
import { RapierPhysics } from '@infrastructure/physics/RapierPhysics';
import * as track from '@main/demo/playerTrack';

const STEP = 1 / 60;
const PLAYER = entityId('player');
const PLATFORM = entityId('platform');
const NORTH: MotorCommand = { x: 0, z: -1, jump: false, sprint: false };
const STILL = { ...NORTH, z: 0 };

const worlds: RapierPhysics[] = [];
afterEach(() => {
  for (const world of worlds.splice(0)) world.dispose();
});

/** A mesma pista da demonstração, com o Rapier de verdade. */
async function startAt(spawn: Vec3) {
  const physics = await RapierPhysics.create();
  worlds.push(physics);
  for (const box of [track.FLOOR, ...track.TRACK_BOXES]) physics.addSolid(box);
  physics.addPlatform(PLATFORM, track.PLATFORM_SIZE, track.PLATFORM_PATH.from);
  physics.addSensor(entityId('star'), { kind: 'item', position: vec3(0, 1, 0), radius: 0.5 });
  physics.addCharacter(PLAYER, spawn);
  physics.step(STEP);
  const motor = new PlayerMotor(physics, PLAYER, spawn);
  let time = 0;
  /** Um passo; devolve o estado depois dele. */
  const step = (command: MotorCommand) => {
    time += STEP;
    physics.movePlatform(PLATFORM, platformPosition(track.PLATFORM_PATH, time));
    physics.step(STEP);
    motor.update(STEP, command);
    return motor.state;
  };
  const run = (seconds: number, command: MotorCommand) => {
    const states = [];
    for (let i = 0; i < Math.round(seconds / STEP); i++) states.push(step(command));
    return states;
  };
  return { physics, motor, step, run };
}

describe('Rampas e degraus', () => {
  it('sobe a rampa de 30° sem sair do chão nem travar', async () => {
    const { run } = await startAt(vec3(track.LANE.ramp30, 0, 1));
    run(0.4, NORTH);
    const climb = run(0.8, NORTH);
    expect(climb.every((state) => state.grounded)).toBe(true);
    expect(run(0.6, NORTH).at(-1)?.position.y).toBeCloseTo(track.RAMP_HEIGHT, 1);
  });

  it('desce a rampa de 30° disparando, sem quicar', async () => {
    const top = vec3(track.LANE.ramp30, track.RAMP_HEIGHT, -7);
    const { run } = await startAt(top);
    const states = run(1.6, { ...NORTH, z: 1, sprint: true });
    expect(states.at(-1)?.position.y).toBeCloseTo(0, 1);
    expect(states.filter((state) => state.airborne)).toEqual([]);
  });

  it('fica parado na rampa de 30°, sem escorregar', async () => {
    const { run } = await startAt(vec3(track.LANE.ramp30, 0, 1));
    run(0.7, NORTH);
    const before = run(0.3, STILL).at(-1)?.position;
    const after = run(2, STILL).at(-1)?.position;
    expect(after?.y).toBeGreaterThan(0.4);
    expect(after?.z).toBeCloseTo(before?.z ?? NaN, 2);
  });

  it.each([false, true])('não sobe a rampa de 50° (pulando sem parar: %s)', async (hopping) => {
    const { step } = await startAt(vec3(track.LANE.ramp50, 0, 1));
    let highest = 0;
    for (let i = 0; i < 360; i++) {
      const { position } = step({ ...NORTH, sprint: true, jump: hopping && i % 4 < 2 });
      highest = Math.max(highest, position.y);
    }
    expect(highest).toBeLessThan(hopping ? track.RAMP_HEIGHT - 0.2 : 0.3);
  });

  it('sobe a escada correndo, quase sem perder velocidade', async () => {
    const { run } = await startAt(vec3(track.LANE.gaps, 0, 1.5));
    const states = run(1.6, NORTH);
    expect(states.at(-1)?.position.y).toBeCloseTo(track.DECK_HEIGHT, 1);
    expect(states.some((state) => state.airborne)).toBe(false);
    expect(states.at(-1)?.position.z).toBeLessThan(1.5 - 1.6 * 4.6 * 0.85);
  });
});

describe('Escada', () => {
  it.each([
    [0.15, 0],
    [0.6, 20],
    [1, 45],
  ])('sobe a %d da velocidade e a %i graus', async (input, degrees) => {
    const { step } = await startAt(vec3(track.LANE.gaps, 0, 1.5));
    const angle = (degrees * Math.PI) / 180;
    let height = 0;
    for (let i = 0; i < 600 && height < track.DECK_HEIGHT - 0.05; i++) {
      height = step({
        ...NORTH,
        x: Math.sin(angle) * input * (i % 60 < 30 ? 1 : -1),
        z: -Math.cos(angle) * input,
      }).position.y;
    }
    expect(height).toBeCloseTo(track.DECK_HEIGHT, 1);
  });

  it('desce disparando sem perder o chão', async () => {
    const { run } = await startAt(vec3(track.LANE.gaps, track.DECK_HEIGHT, -5));
    const states = run(1.2, { ...NORTH, z: 1, sprint: true });
    expect(states.at(-1)?.position.y).toBeCloseTo(0, 1);
    expect(states.filter((state) => state.airborne)).toEqual([]);
  });
});

describe('Vãos e subidas do documento', () => {
  /** Corre pelo bloco e pula o mais tarde possível, a `margin` metros da borda. */
  const crosses = async (gap: (typeof track.GAPS)[number], sprint: boolean, margin = 0.15) => {
    const start = vec3(track.LANE.gaps, track.DECK_HEIGHT, gap.edge + 4);
    const { step } = await startAt(start);
    const landing = gap.edge - gap.width;
    for (let i = 0; i < 180; i++) {
      const { position, grounded } = step({ ...NORTH, sprint });
      if (position.z > gap.edge + margin) continue;
      let state = step({ ...NORTH, sprint, jump: true });
      while (!state.grounded) state = step({ ...NORTH, sprint, jump: true });
      expect(grounded).toBe(true);
      return state.position.y > track.DECK_HEIGHT - 0.1 && state.position.z < landing + 0.35;
    }
    throw new Error('Não chegou à borda');
  };

  it('passa o vão de 2,6 m correndo', async () => {
    expect(await crosses(track.GAPS[0], false)).toBe(true);
  });

  it('o vão de 4,0 m só passa disparando', async () => {
    expect(await crosses(track.GAPS[1], true)).toBe(true);
    // Mesmo no último instante, já fora da borda.
    expect(await crosses(track.GAPS[1], false, 0)).toBe(false);
  });

  it.each([
    [0, true],
    [1, false],
  ] as const)('subida %i: alcança? %s', async (index, reachable) => {
    // Várias distâncias e velocidades: uma só poderia dar certo ou errado por sorte.
    let highest = 0;
    for (const sprint of [false, true]) {
      for (const distance of [0.35, 0.8, 1.4, 2]) {
        const { step } = await startAt(
          vec3(track.LANE.climbs, 0, track.CLIMB_STARTS[index] + distance + 1),
        );
        for (let i = 0; i < 90; i++) {
          const nearWall = step({ ...NORTH, sprint, jump: i > 12 }).position.y;
          if (i > 80) highest = Math.max(highest, nearWall);
        }
      }
    }
    if (reachable) expect(highest).toBeCloseTo(track.CLIMBS[index], 1);
    else expect(highest).toBeLessThan(0.5);
  });
});

describe('Quina de 1,7 m', () => {
  it('apertar pular sem parar contra ela não ajuda', async () => {
    const { step } = await startAt(vec3(track.LANE.climbs, 0, track.CLIMB_STARTS[1] + 1.5));
    let highest = 0;
    for (let i = 0; i < 900; i++) {
      const { position } = step({ ...NORTH, sprint: true, jump: i % 4 < 2 || i % 40 < 24 });
      highest = Math.max(highest, position.y);
    }
    expect(highest).toBeLessThan(1.65);
  });
});

describe('Plataforma, sensores e câmera', () => {
  it('dá para andar sobre a plataforma, para qualquer lado', async () => {
    for (const [x, z] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const start = track.PLATFORM_PATH.from;
      const spawn = vec3(start.x, start.y + track.PLATFORM_SIZE.y / 2, start.z);
      const { run, motor } = await startAt(spawn);
      run(0.2, STILL);
      const before = motor.state.position;
      run(0.2, { ...STILL, x, z });
      const { position } = motor.state;
      const walked = (position.x - before.x) * x + (position.z - before.z) * z;
      expect(walked).toBeGreaterThan(0.4);
    }
  });

  it('a plataforma carrega quem está parado nela', async () => {
    const { from, to } = track.PLATFORM_PATH;
    const top = track.PLATFORM_SIZE.y / 2;
    const { run } = await startAt(vec3(from.x, from.y + top, from.z));
    const state = run(3, STILL).at(-1);
    expect(state?.position.z).toBeCloseTo(to.z, 1);
    expect(state?.grounded).toBe(true);
  });

  it('a plataforma empurra quem está na frente', async () => {
    const { from } = track.PLATFORM_PATH;
    const { run } = await startAt(vec3(from.x, 0, from.z - 2));
    const states = run(2, STILL);
    expect(states.at(-1)?.position.z).toBeLessThan(from.z - 3);
  });

  it('avisa quais sensores o jogador toca', async () => {
    const { physics, motor } = await startAt(vec3(0, 0, 0));
    expect(physics.sensorsTouching(PLAYER)).toEqual(['star']);
    motor.teleport(vec3(5, 0, 5));
    expect(physics.sensorsTouching(PLAYER)).toEqual([]);
  });

  it('a esfera da câmera para antes da parede e ignora jogador e sensores', async () => {
    const { physics } = await startAt(vec3(0, 0, 0));
    expect(physics.castSphere(vec3(0, 1, 2), vec3(0, 1, -2), 0.25)).toBe(1);
    const wall = track.LANE.wall;
    const reach = physics.castSphere(vec3(wall, 2, 0), vec3(wall, 2, -4), 0.25);
    expect(reach).toBeCloseTo(1.75 / 4, 2);
  });

  it('reclama de um personagem que não existe', async () => {
    const { physics } = await startAt(vec3(0, 0, 0));
    expect(() => physics.sensorsTouching(entityId('outro'))).toThrow(/outro/);
  });
});
