import { describe, expect, it } from 'vitest';
import { type AnimationInput, PlayerAnimation } from '@application/systems/player/PlayerAnimation';

const STILL: AnimationInput = { speed: 0, airborne: false, jumped: false, attack: false };
const RUNNING = { ...STILL, speed: 4.6 };
const FLYING = { ...STILL, airborne: true };
const STEP = 1 / 60;

function createAnimation() {
  const animation = new PlayerAnimation();
  const play = (input: AnimationInput, seconds = STEP) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) animation.update(STEP, input);
    const { legs, torso } = animation.pose;
    return [legs.state, torso.state];
  };
  return { animation, play };
}

describe('Animação do explorador', () => {
  it.each([
    [0, 'idle'],
    [1.4, 'walk'],
    [4.6, 'run'],
    [7, 'sprint'],
  ])('a %d m/s toca %s', (speed, state) => {
    const { play } = createAnimation();
    expect(play({ ...STILL, speed }, 0.1)).toEqual([state, state]);
  });

  it('perto do limite, não fica piscando entre andar e correr', () => {
    const { play } = createAnimation();
    play(RUNNING);
    expect(play({ ...STILL, speed: 2.1 })[0]).toBe('run');
    play({ ...STILL, speed: 1.4 });
    expect(play({ ...STILL, speed: 2.3 })[0]).toBe('walk');
  });

  it('pulo parado: início, ar, pouso e descanso', () => {
    const { play } = createAnimation();
    expect(play({ ...FLYING, jumped: true })[0]).toBe('jumpStart');
    expect(play(FLYING, 0.3)[0]).toBe('jumpStart');
    expect(play(FLYING, 0.2)[0]).toBe('airborne');
    expect(play(STILL)[0]).toBe('land');
    expect(play(STILL, 0.5)[0]).toBe('idle');
  });

  it('quem pousa correndo volta direto a correr', () => {
    const { play } = createAnimation();
    play(FLYING);
    expect(play(RUNNING)[0]).toBe('run');
  });

  it('atacar correndo usa só o tronco', () => {
    const { play } = createAnimation();
    play(RUNNING);
    expect(play({ ...RUNNING, attack: true })).toEqual(['run', 'attack']);
    expect(play(RUNNING, 0.7)).toEqual(['run', 'run']);
  });

  it('atacar parado usa o corpo todo', () => {
    const { play } = createAnimation();
    expect(play({ ...STILL, attack: true })).toEqual(['attack', 'attack']);
    expect(play(STILL, 0.7)).toEqual(['idle', 'idle']);
  });

  it('segurar o ataque golpeia de novo, com uma nova entrada', () => {
    const { animation, play } = createAnimation();
    const attacking = { ...STILL, attack: true };
    play(attacking);
    const first = animation.pose.torso;
    play(attacking, 0.65);
    expect(animation.pose.torso.state).toBe('attack');
    expect(animation.pose.torso.entry).not.toBe(first.entry);
    expect(animation.pose.legs).toEqual(animation.pose.torso);
  });

  it('o dano interrompe o ataque', () => {
    const { animation, play } = createAnimation();
    play({ ...RUNNING, attack: true });
    expect(animation.isAttacking).toBe(true);
    animation.hurt();
    expect(play(RUNNING)).toEqual(['run', 'hurt']);
    expect(animation.isAttacking).toBe(false);
  });

  it('a morte não sai sozinha: só ao renascer', () => {
    const { animation, play } = createAnimation();
    animation.die();
    expect(play({ ...RUNNING, attack: true }, 3)).toEqual(['dead', 'dead']);
    animation.hurt();
    expect(play(STILL)).toEqual(['dead', 'dead']);
    animation.reset();
    expect(play(STILL)).toEqual(['idle', 'idle']);
  });

  it('comemora a vitória', () => {
    const { animation, play } = createAnimation();
    animation.celebrate();
    expect(play(STILL)).toEqual(['victory', 'victory']);
  });

  it('olha em volta depois de 12 s parado e volta ao descanso', () => {
    const { play } = createAnimation();
    expect(play(STILL, 11.9)[0]).toBe('idle');
    expect(play(STILL, 0.3)[0]).toBe('idleLook');
    expect(play(STILL, 5)[0]).toBe('idle');
  });
});
