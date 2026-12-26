import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '@application/events/EventBus';
import { type GameEventMap } from '@application/events/GameEvent';
import { COMBAT_SOUNDS, connectCombatSounds, WIND_SOUND } from '@application/systems/CombatSounds';
import { vec3 } from '@domain/shared/Vec3';
import { hearAt } from '@infrastructure/audio/hearAt';

const FILES = Object.keys(import.meta.glob('/assets/audio/{sfx,ambience}/*.mp3'));
/** Olhando para -Z: a direita é +X. */
const listener = { position: vec3(0, 0, 0), target: vec3(0, 0, -1) };

describe('Sons do combate', () => {
  it('todos os arquivos existem em assets/', () => {
    for (const name of COMBAT_SOUNDS) {
      const path = name === WIND_SOUND ? 'ambience/desert' : `sfx/${name}`;
      expect(FILES).toContain(`/assets/audio/${path}.mp3`);
    }
  });

  it('o aviso do bote toca de onde o rastejante está; a cura toca sem lugar', () => {
    const events = new EventBus<GameEventMap>(vi.fn());
    const playEffect = vi.fn();
    connectCombatSounds(events, { playEffect });
    const position = vec3(3, 0, 1);
    events.publish({ type: 'CombatCue', cue: 'crawler_warning', position });
    events.publish({ type: 'PlayerHealed', heartsLeft: 2 });
    expect(playEffect.mock.calls).toEqual([['boss_throw', position], ['heart']]);
  });

  it('longe soa mais baixo até sumir, e o lado acompanha a câmera', () => {
    expect(hearAt(listener, vec3(0, 0, -5))).toEqual({ volume: 1, pan: 0 });
    const right = hearAt(listener, vec3(12, 0, 0));
    expect(right.volume).toBeGreaterThan(0.3);
    expect(right.volume).toBeLessThan(0.7);
    expect(right.pan).toBeGreaterThan(0.5);
    expect(hearAt(listener, vec3(-12, 0, 0)).pan).toBeLessThan(-0.5);
    expect(hearAt(listener, vec3(0, 0, -40)).volume).toBe(0);
    expect(hearAt(listener, vec3(0, 3, 0)).pan).toBe(0);
  });
});
