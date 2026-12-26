import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '@application/events/EventBus';
import { type GameEventMap } from '@application/events/GameEvent';
import { type GameState } from '@application/events/GameState';
import { connectMusic } from '@application/systems/audio/Music';
import { entityId } from '@domain/shared/ids';
import { vec3 } from '@domain/shared/Vec3';

function create() {
  const events = new EventBus<GameEventMap>(vi.fn());
  const audio = { playMusic: vi.fn(), playAmbience: vi.fn(), duckMusic: vi.fn() };
  connectMusic(events, audio);
  const moveTo = (to: GameState) => {
    events.publish({ type: 'GameStateChanged', from: 'boot', to });
  };
  return { events, audio, moveTo };
}

describe('Música por estado', () => {
  it('menu, mapa e fase têm cada um a sua', () => {
    const { events, audio, moveTo } = create();
    moveTo('menu');
    expect(audio.playMusic).toHaveBeenLastCalledWith('menu');
    expect(audio.playAmbience).toHaveBeenLastCalledWith('forest');
    moveTo('map');
    expect(audio.playMusic).toHaveBeenLastCalledWith('menu');
    expect(audio.playAmbience).toHaveBeenLastCalledWith(null);
    events.publish({ type: 'LevelStarted', levelId: 'ice-2' });
    expect(audio.playMusic).toHaveBeenLastCalledWith('ice');
    expect(audio.playAmbience).toHaveBeenLastCalledWith('ice');
  });

  it('carregando, continua o que tocava', () => {
    const { audio, moveTo } = create();
    moveTo('loading');
    expect(audio.playMusic).not.toHaveBeenCalled();
  });

  it('a do chefe entra com ele, continua na pausa e devolve a do mundo quando ele cai', () => {
    const { events, audio, moveTo } = create();
    events.publish({ type: 'LevelStarted', levelId: 'volcano-boss' });
    events.publish({ type: 'BossArrived' });
    moveTo('paused');
    moveTo('playing');
    expect(audio.playMusic.mock.calls).toEqual([['volcano'], ['boss']]);
    events.publish({ type: 'BossDefeated' });
    expect(audio.playMusic).toHaveBeenLastCalledWith('volcano');
  });

  it('fica ao fundo na pausa e no resultado, e por instantes nos momentos importantes', () => {
    const { events, audio, moveTo } = create();
    for (const state of ['paused', 'level_completed', 'game_over'] as const) {
      moveTo(state);
      expect(audio.duckMusic).toHaveBeenLastCalledWith(Infinity);
      moveTo('playing');
      expect(audio.duckMusic).toHaveBeenLastCalledWith(0);
    }
    events.publish({
      type: 'CheckpointActivated',
      checkpoint: { id: entityId('a'), position: vec3(0, 0, 0) },
    });
    const seconds: unknown = audio.duckMusic.mock.lastCall?.[0];
    expect(seconds).toBeGreaterThan(0);
    expect(seconds).toBeLessThan(5);
  });
});
