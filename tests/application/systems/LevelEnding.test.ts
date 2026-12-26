import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '@application/events/EventBus';
import { type GameEventMap } from '@application/events/GameEvent';
import { type LevelExit } from '@application/levels/LevelLayout';
import { connectBossMusic } from '@application/systems/BossMusic';
import { ENDING } from '@application/systems/boss/bossConfig';
import { LevelEnding } from '@application/systems/LevelEnding';
import { vec3 } from '@domain/shared/Vec3';

const exit = (kind: LevelExit['kind']): LevelExit => ({
  kind,
  position: vec3(1, 0, 2),
  turnDegrees: 0,
});
const boss = { position: vec3(0, 0, 0), turnDegrees: 0, radius: 9, pillars: [] };

function create(layout: ConstructorParameters<typeof LevelEnding>[0]) {
  const events = new EventBus<GameEventMap>(vi.fn());
  const cues: string[] = [];
  events.on('WorldCue', ({ cue }) => cues.push(cue));
  const onPortal = vi.fn();
  return { ending: new LevelEnding(layout, events, onPortal), cues, onPortal };
}

describe('Cena do fim da fase', () => {
  it('antes do objetivo, não muda nada', () => {
    const { ending } = create({ boss, exit: exit('portal') });
    expect(ending.update(1)).toBe(1);
    expect(ending).toMatchObject({ isPlaying: false, secondsSinceGoal: null });
  });

  it('o portal comum leva direto ao resultado', () => {
    const { ending, cues } = create({ boss: null, exit: exit('portal') });
    ending.start();
    expect(ending.isPlaying).toBe(false);
    expect(cues).toEqual([]);
  });

  it('o baú se abre na hora e segura o resultado por um instante', () => {
    const { ending, cues } = create({ boss: null, exit: exit('chest') });
    ending.start();
    expect(cues).toEqual(['chest_open']);
    expect(ending.isPlaying).toBe(true);
    expect(ending.update(ENDING.chestSeconds)).toBe(1);
    expect(ending.isPlaying).toBe(false);
  });

  it('o chefe cai em câmera lenta, e o portal acende uma vez', () => {
    const { ending, cues, onPortal } = create({ boss, exit: exit('portal') });
    ending.start();
    expect(ending.update(1)).toBe(ENDING.slowScale);
    ending.update(1);
    expect(ending.update(0.2)).toBe(1);
    expect(onPortal).not.toHaveBeenCalled();
    for (let i = 0; i < 10; i++) ending.update(1);
    expect(onPortal).toHaveBeenCalledTimes(1);
    expect(cues).toEqual(['portal_open']);
    expect(ending.isPlaying).toBe(false);
  });
});

describe('Música do chefe', () => {
  it('entra com ele, continua na pausa e sai quando a luta acaba', () => {
    const events = new EventBus<GameEventMap>(vi.fn());
    const playMusic = vi.fn();
    connectBossMusic(events, { playMusic });
    events.publish({ type: 'BossArrived' });
    events.publish({ type: 'GameStateChanged', from: 'playing', to: 'paused' });
    events.publish({ type: 'GameStateChanged', from: 'paused', to: 'playing' });
    expect(playMusic.mock.calls).toEqual([['boss']]);
    events.publish({ type: 'BossDefeated' });
    expect(playMusic).toHaveBeenLastCalledWith(null);
    events.publish({ type: 'BossArrived' });
    events.publish({ type: 'GameStateChanged', from: 'paused', to: 'map' });
    expect(playMusic).toHaveBeenLastCalledWith(null);
  });
});
