import { describe, expect, it } from 'vitest';
import { GameLoop } from '@application/loop/GameLoop';
import { type MotorCommand, PlayerMotor } from '@application/systems/player/PlayerMotor';
import { entityId } from '@domain/shared/ids';
import { vec3 } from '@domain/shared/Vec3';
import { FlatWorldPhysics } from '../../../doubles/FlatWorldPhysics';

const STILL: MotorCommand = { x: 0, z: 0, jump: false, sprint: false };
const JUMP = { ...STILL, jump: true };
const RIGHT = { ...STILL, x: 1 };
const STEP = 1 / 60;

function createMotor() {
  const physics = new FlatWorldPhysics();
  const motor = new PlayerMotor(physics, entityId('player'), vec3(0, 0, 0));
  motor.update(STEP, STILL);
  const run = (seconds: number, command: MotorCommand, step = STEP) => {
    let highest = -Infinity;
    for (let i = 0; i < Math.round(seconds / step); i++) {
      motor.update(step, command);
      highest = Math.max(highest, motor.state.position.y);
    }
    return highest;
  };
  return { physics, motor, run };
}

describe('Altura do pulo', () => {
  it.each([30, 60, 144])('é de 1,6 m ± 3%% com o jogo a %i quadros por segundo', (fps) => {
    const { motor } = createMotor();
    const queue: ((timeMs: number) => void)[] = [];
    let highest = 0;
    const loop = new GameLoop({
      scheduler: {
        request: (callback) => {
          queue.push(callback);
          return () => queue.splice(0);
        },
      },
      update: (deltaSeconds) => {
        motor.update(deltaSeconds, JUMP);
        highest = Math.max(highest, motor.state.position.y);
      },
      render: () => undefined,
    });
    loop.start();
    for (let frame = 0; frame <= fps; frame++) queue.shift()?.((frame * 1000) / fps);
    expect(Math.abs(highest / 1.6 - 1)).toBeLessThan(0.03);
  });

  it.each([30, 60, 144])('também vale se o próprio passo for de 1/%i s', (rate) => {
    const { run } = createMotor();
    expect(Math.abs(run(1, JUMP, 1 / rate) / 1.6 - 1)).toBeLessThan(0.03);
  });

  it('soltar o botão cedo encurta o pulo', () => {
    const { run } = createMotor();
    const highest = Math.max(run(0.05, JUMP), run(1, STILL));
    expect(highest).toBeGreaterThan(0.4);
    expect(highest).toBeLessThan(1);
  });

  it('segurar o botão não faz pular de novo ao pousar', () => {
    const { motor, run } = createMotor();
    run(1, JUMP);
    expect(motor.state.grounded).toBe(true);
  });

  it('cai mais rápido do que sobe, até a velocidade máxima', () => {
    const { physics, motor, run } = createMotor();
    physics.hasFloor = false;
    run(0.1, STILL);
    const before = motor.state.velocity.y;
    motor.update(STEP, STILL);
    expect(before - motor.state.velocity.y).toBeCloseTo(25 * 1.4 * STEP);
    run(3, STILL);
    expect(motor.state.velocity.y).toBe(-20);
  });

  it('bater a cabeça interrompe a subida', () => {
    const { physics, motor, run } = createMotor();
    physics.ceilingY = 0.5;
    run(0.1, JUMP);
    expect(motor.state.velocity.y).toBeLessThanOrEqual(0);
  });
});

describe('Tolerâncias do pulo', () => {
  /** Sai da borda e aperta pular quando já se passaram `seconds` sem chão. */
  const jumpAfterLeaving = (seconds: number) => {
    const { physics, motor, run } = createMotor();
    physics.hasFloor = false;
    run(seconds, STILL, 0.01);
    motor.update(0.01, JUMP);
    return motor.state.jumped;
  };

  it('aceita o pulo 0,09 s depois da borda', () => {
    expect(jumpAfterLeaving(0.09)).toBe(true);
  });

  it('recusa o pulo 0,12 s depois da borda', () => {
    expect(jumpAfterLeaving(0.12)).toBe(false);
  });

  it('não dá um segundo pulo no ar', () => {
    const { motor, run } = createMotor();
    run(0.05, JUMP);
    motor.update(STEP, STILL);
    motor.update(STEP, JUMP);
    expect(motor.state.jumped).toBe(false);
  });

  /** Aperta pular a `seconds` de tocar o chão, que aparece na hora marcada. */
  const jumpBeforeLanding = (seconds: number) => {
    const { physics, motor, run } = createMotor();
    physics.hasFloor = false;
    run(0.5, STILL, 0.01);
    run(seconds, JUMP, 0.01);
    physics.hasFloor = true;
    motor.update(0.01, JUMP);
    motor.update(0.01, JUMP);
    return motor.state.velocity.y > 0;
  };

  it('lembra do botão apertado pouco antes de pousar', () => {
    expect(jumpBeforeLanding(0.1)).toBe(true);
  });

  it('esquece o botão apertado cedo demais', () => {
    expect(jumpBeforeLanding(0.2)).toBe(false);
  });
});

describe('Andar', () => {
  it('chega à velocidade de corrida e à de disparada', () => {
    const { motor, run } = createMotor();
    run(0.5, RIGHT);
    expect(motor.state.velocity.x).toBeCloseTo(4.6);
    run(0.5, { ...RIGHT, sprint: true });
    expect(motor.state.velocity.x).toBeCloseTo(7);
  });

  it('acelera menos no ar do que no chão', () => {
    const ground = createMotor();
    ground.motor.update(STEP, RIGHT);
    const air = createMotor();
    air.physics.hasFloor = false;
    air.motor.update(STEP, STILL);
    air.motor.update(STEP, RIGHT);
    expect(air.motor.state.velocity.x).toBeLessThan(ground.motor.state.velocity.x);
  });

  it('não começa a disparar no meio do pulo', () => {
    const { motor, run } = createMotor();
    run(0.5, RIGHT);
    run(0.4, { ...RIGHT, jump: true, sprint: true });
    expect(motor.state.velocity.x).toBeCloseTo(4.6);
  });

  it('para sozinho ao soltar', () => {
    const { motor, run } = createMotor();
    run(0.5, RIGHT);
    run(0.2, STILL);
    expect(motor.state.velocity.x).toBe(0);
  });

  it('gira aos poucos para onde anda', () => {
    const { motor, run } = createMotor();
    motor.update(STEP, RIGHT);
    expect(motor.state.facing).toBeGreaterThan(0);
    expect(motor.state.facing).toBeLessThan(Math.PI / 2);
    run(1, RIGHT);
    expect(motor.state.facing).toBeCloseTo(Math.PI / 2);
  });

  it('a parede tira só a velocidade que a empurra', () => {
    const { physics, motor, run } = createMotor();
    physics.wallX = 0.1;
    run(0.5, { ...STILL, x: 0.7, z: 0.7 });
    expect(motor.state.velocity.x).toBeCloseTo(0);
    expect(motor.state.velocity.z).toBeCloseTo(0.7 * 4.6);
  });

  it('quem pula de uma plataforma leva a velocidade dela', () => {
    const { physics, motor } = createMotor();
    physics.carried = vec3(0.05, 0, 0);
    motor.update(STEP, STILL);
    motor.update(STEP, JUMP);
    expect(motor.state.velocity.x).toBeCloseTo(3);
  });

  it('renasce parado e sem pulo guardado', () => {
    const { motor, run } = createMotor();
    run(0.3, { ...RIGHT, jump: true });
    motor.teleport(vec3(5, 0, 5), 1);
    motor.update(STEP, STILL);
    expect(motor.state).toMatchObject({
      position: vec3(5, 0, 5),
      velocity: vec3(0, 0, 0),
      facing: 1,
    });
  });
});
