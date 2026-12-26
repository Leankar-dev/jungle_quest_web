import { describe, expect, it } from 'vitest';
import { PlayerMotor } from '@application/systems/player/PlayerMotor';
import { SURFACES, type SurfaceProfile } from '@application/systems/world/surfaceProfiles';
import { entityId } from '@domain/shared/ids';
import { vec3 } from '@domain/shared/Vec3';
import { FlatWorldPhysics } from '../../../doubles/FlatWorldPhysics';

const STEP = 1 / 60;
const STILL = { x: 0, z: 0, jump: false, sprint: false };
const RIGHT = { ...STILL, x: 1 };

function standOn(surface: SurfaceProfile) {
  const motor = new PlayerMotor(new FlatWorldPhysics(), entityId('player'), vec3(0, 0, 0));
  motor.update(STEP, STILL);
  motor.surface = surface;
  const run = (seconds: number, command = STILL) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) motor.update(STEP, command);
  };
  return { motor, run, speed: () => motor.state.velocity.x };
}

/** Metros até parar, vindo da velocidade máxima. */
function brakingDistance(surface: SurfaceProfile): number {
  const { motor, run } = standOn(surface);
  run(3, RIGHT);
  const from = motor.state.position.x;
  run(4);
  return motor.state.position.x - from;
}

describe('Perfis de superfície', () => {
  it('no gelo, demora a pegar velocidade e escorrega bem mais que no chão firme', () => {
    const firm = standOn(SURFACES.firm);
    const ice = standOn(SURFACES.ice);
    firm.run(0.2, RIGHT);
    ice.run(0.2, RIGHT);
    expect(ice.speed()).toBeLessThan(firm.speed() * 0.6);
    expect(brakingDistance(SURFACES.firm)).toBeLessThan(0.4);
    expect(brakingDistance(SURFACES.ice)).toBeGreaterThan(2);
    expect(brakingDistance(SURFACES.ice)).toBeLessThan(5);
  });

  it('no gelo, o jogador ainda manda: inverte a direção em menos de 1 s', () => {
    const { run, speed } = standOn(SURFACES.ice);
    run(3, RIGHT);
    run(0.9, { ...STILL, x: -1 });
    expect(speed()).toBeLessThan(-2);
  });

  it('na areia movediça, anda devagar e afunda até ser engolido', () => {
    const { motor, run, speed } = standOn(SURFACES.quicksand);
    run(1, RIGHT);
    expect(speed()).toBeLessThan(2.5);
    expect(motor.state.sunk).toBeCloseTo(0.45, 1);
    expect(motor.isSwallowed).toBe(false);
    run(2);
    expect(motor.isSwallowed).toBe(true);
  });

  it('pular várias vezes solta da areia; a cada pulo, menos fundo', () => {
    const { motor, run } = standOn(SURFACES.quicksand);
    run(2);
    const depths = [motor.state.sunk];
    for (let i = 0; i < 3; i++) {
      run(STEP, { ...STILL, jump: true });
      run(0.5);
      depths.push(motor.state.sunk);
    }
    expect(depths).toEqual([...depths].sort((a, b) => b - a));
    expect(depths.at(-1)).toBeLessThan(0.2);
  });

  it('atolado, o pulo é mais baixo', () => {
    const peak = (seconds: number) => {
      const { motor, run } = standOn(SURFACES.quicksand);
      run(seconds);
      let top = 0;
      for (let i = 0; i < 40; i++) {
        motor.update(STEP, { ...STILL, jump: true });
        top = Math.max(top, motor.state.position.y);
      }
      return top;
    };
    expect(peak(2)).toBeLessThan(peak(0) * 0.7);
  });

  it('de volta ao chão firme, o corpo se solta e a velocidade volta', () => {
    const { motor, run, speed } = standOn(SURFACES.quicksand);
    run(1.5, RIGHT);
    motor.surface = SURFACES.firm;
    run(0.5, RIGHT);
    expect(motor.state.sunk).toBe(0);
    expect(speed()).toBeCloseTo(4.6);
  });

  it('chão novo é só um conjunto de números: a lama funciona sem mexer no movimento', () => {
    const mud = { ...SURFACES.firm, speedFactor: 0.5, braking: 2 };
    const { run, speed } = standOn(mud);
    run(1, RIGHT);
    expect(speed()).toBeCloseTo(2.3);
    expect(brakingDistance(mud)).toBeLessThan(brakingDistance(SURFACES.firm));
  });
});
