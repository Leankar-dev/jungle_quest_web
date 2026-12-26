import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '@application/events/EventBus';
import { type Footing, type GameEventMap } from '@application/events/GameEvent';
import { footingOf } from '@application/levels/footing';
import {
  EMITTER_SOUNDS,
  Emitters,
  type EmitterView,
  LAVA_HISS,
  PORTAL_HUM,
} from '@application/systems/audio/Emitters';
import { connectFootsteps, STEP_SOUNDS } from '@application/systems/audio/Footsteps';
import { connectGameSounds, GAME_SOUNDS } from '@application/systems/audio/GameSounds';
import { MoveCues } from '@application/systems/player/MoveCues';
import { entityId, type LevelId } from '@domain/shared/ids';
import { type Vec3, vec3 } from '@domain/shared/Vec3';
import { testLayout } from '../../../doubles/testLayout';

const FILES = Object.keys(import.meta.glob('/assets/audio/sfx/*.mp3'));
const layoutOf = (id: LevelId) =>
  testLayout({ id, objective: { type: 'reach_portal' }, targetSeconds: 60 });
const newBus = () => new EventBus<GameEventMap>(vi.fn());

describe('Sons da fase', () => {
  it('todos os arquivos existem em assets/', () => {
    for (const name of [...GAME_SOUNDS, ...STEP_SOUNDS, ...EMITTER_SOUNDS]) {
      expect(FILES).toContain(`/assets/audio/sfx/${name}.mp3`);
    }
  });

  it('conquistas tocam sem lugar; o pulo, de onde aconteceu', () => {
    const events = newBus();
    const playEffect = vi.fn();
    connectGameSounds(events, { playEffect });
    events.publish({ type: 'PlayerHealed', heartsLeft: 2 });
    expect(playEffect).toHaveBeenLastCalledWith('heart');
    const position = vec3(1, 0, 2);
    events.publish({ type: 'MoveCue', cue: 'jump', position });
    expect(playEffect.mock.lastCall?.slice(0, 2)).toEqual(['jump', position]);
  });
});

describe('Passos', () => {
  function walk(footing: Footing, speed: number, steps: number) {
    const events = newBus();
    const played: { name: string; volume: number; pitch: number }[] = [];
    let seed = 1;
    const random = { next: () => (seed = (seed * 16807) % 2147483647) / 2147483647 };
    connectFootsteps(
      events,
      {
        playEffect: (name, _position, { volume = 0, pitch = 0 } = {}) => {
          played.push({ name, volume, pitch });
        },
      },
      random,
    );
    for (let i = 0; i < steps; i++) {
      events.publish({
        type: 'FootStep',
        side: 'left',
        position: vec3(0, 0, 0),
        facing: 0,
        speed,
        footing,
      });
    }
    return played;
  }

  it('usa as três variações, sem repetir a anterior, com tom em ±6%', () => {
    const played = walk('soil', 3, 200);
    expect(new Set(played.map(({ name }) => name)).size).toBe(3);
    played.forEach(({ name, pitch }, i) => {
      expect(name).not.toBe(played[i - 1]?.name);
      expect(Math.abs(pitch - 1)).toBeLessThanOrEqual(0.06);
    });
  });

  it('muda com o chão, e correr soa mais forte', () => {
    expect(walk('sand', 3, 1)[0]?.name).toMatch(/^step_desert_/);
    expect(walk('snow', 3, 1)[0]?.name).toMatch(/^step_ice_/);
    expect(walk('stone', 3, 1)[0]?.name).toMatch(/^step_volcano_/);
    expect(walk('soil', 7, 1)[0]?.volume).toBeGreaterThan(walk('soil', 1.4, 1)[0]?.volume ?? 1);
  });
});

describe('Que chão é este', () => {
  const ice = layoutOf('ice-1');
  const footingAt = footingOf({
    world: 'ice',
    terrain: {
      ...ice.terrain,
      zones: [{ id: entityId('z'), surface: 'ice', position: vec3(5, 0, 5), width: 4, depth: 4 }],
    },
  });

  it.each<[string, Vec3, Footing]>([
    ['o chão do mundo', vec3(-5, 0, -5), 'snow'],
    ['a mancha de gelo', vec3(5, 0, 5), 'ice'],
    ['uma plataforma acima dele', vec3(-5, 2, -5), 'stone'],
  ])('%s', (_name, position, expected) => {
    expect(footingAt(position)).toBe(expected);
  });
});

describe('Pulo e pouso', () => {
  it('um degrau não é pouso; uma queda é, uma vez só', () => {
    const cues = new MoveCues();
    expect(cues.next({ jumped: true, grounded: false }, 0.1)).toBe('jump');
    expect(cues.next({ jumped: false, grounded: true }, 0.1)).toBeNull();
    for (let i = 0; i < 3; i++) cues.next({ jumped: false, grounded: false }, 0.1);
    expect(cues.next({ jumped: false, grounded: true }, 0.1)).toBe('land');
    expect(cues.next({ jumped: false, grounded: true }, 0.1)).toBeNull();
  });
});

describe('Sons contínuos do cenário', () => {
  const base = layoutOf('volcano-1');
  const view = (change: Partial<EmitterView>): EmitterView => ({
    layout: {
      terrain: {
        ...base.terrain,
        zones: [
          { id: entityId('l'), surface: 'lava', position: vec3(10, 0, 0), width: 4, depth: 4 },
        ],
      },
      exit: { kind: 'portal', position: vec3(0, 0, -20), turnDegrees: 0 },
    },
    isPortalOpen: false,
    playerPosition: vec3(0, 0, 0),
    lavaHeight: null,
    ...change,
  });

  it('o portal só soa aberto, e a lava soa na borda mais próxima', () => {
    const setEmitter = vi.fn();
    const emitters = new Emitters(newBus(), { setEmitter });
    emitters.update(view({}));
    expect(setEmitter).toHaveBeenCalledWith(PORTAL_HUM, null);
    expect(setEmitter).toHaveBeenCalledWith(LAVA_HISS, vec3(8, 0, 0));
    emitters.update(view({ isPortalOpen: true, lavaHeight: -3 }));
    expect(setEmitter).toHaveBeenCalledWith(PORTAL_HUM, expect.objectContaining({ z: -20 }));
    expect(setEmitter).toHaveBeenCalledWith(LAVA_HISS, vec3(0, -3, 0));
  });

  it('calam na pausa, e não quando a partida começa', () => {
    const events = newBus();
    const setEmitter = vi.fn();
    new Emitters(events, { setEmitter });
    events.publish({ type: 'GameStateChanged', from: 'loading', to: 'playing' });
    expect(setEmitter).not.toHaveBeenCalled();
    events.publish({ type: 'GameStateChanged', from: 'playing', to: 'paused' });
    expect(setEmitter.mock.calls).toEqual(EMITTER_SOUNDS.map((name) => [name, null]));
  });
});
