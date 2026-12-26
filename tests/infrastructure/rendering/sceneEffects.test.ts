import {
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  type Points,
  Scene,
  Texture,
  Vector3,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '@application/events/EventBus';
import { type GameEventMap } from '@application/events/GameEvent';
import { strikesBetween } from '@infrastructure/rendering/characters/stepStrikes';
import { Debris } from '@infrastructure/rendering/effects/Debris';
import { Fires } from '@infrastructure/rendering/effects/Fires';
import { flicker } from '@infrastructure/rendering/effects/flicker';
import { Footprints } from '@infrastructure/rendering/effects/Footprints';
import { LightShafts } from '@infrastructure/rendering/effects/LightShafts';
import { Weather } from '@infrastructure/rendering/effects/Weather';
import { createWaterMaterial } from '@infrastructure/rendering/materials/waterMaterial';
import { QUALITY } from '@infrastructure/rendering/quality';
import { SceneDepth } from '@infrastructure/rendering/scene/SceneDepth';
import { type StageContent } from '@infrastructure/rendering/scene/Stage';
import { forestTheme } from '@infrastructure/rendering/themes/forest';
import { vec3 } from '@domain/shared/Vec3';

const camera = new PerspectiveCamera();
const ground = { x: 0, y: 0, z: 0, width: 20, depth: 20 };

function create(kind: string, scene: Object3D, events: EventBus<GameEventMap>): StageContent {
  const depth = new SceneDepth(new Scene(), camera);
  switch (kind) {
    case 'pegadas':
      return new Footprints(scene, events);
    case 'pedras':
      return new Debris(scene, new MeshBasicMaterial(), events);
    case 'fogueiras': {
      const fire = { x: 0, y: 0, z: 0, scale: 1 };
      return new Fires(scene, [fire], new Texture(), depth, new Vector3());
    }
    case 'raios de luz':
      return new LightShafts(scene, {
        settings: { per100m2: 5, color: [1, 1, 1] },
        grounds: [ground],
        sunDirection: new Vector3(0, 1, 0),
        noise: new Texture(),
        depth,
        seed: 1,
      });
    default: {
      const [layer] = forestTheme.weather;
      if (!layer) throw new Error('A floresta precisa de clima');
      return new Weather(scene, layer, new Texture(), camera, depth, {
        flow: () => ({ x: 0, y: 0, z: 0, strength: 0 }),
      });
    }
  }
}

const step = {
  type: 'FootStep',
  side: 'left',
  position: vec3(0, 0, 0),
  facing: 0,
  speed: 3,
} as const;

describe('Efeitos do cenário', () => {
  it.each(['pegadas', 'pedras', 'fogueiras', 'raios de luz', 'clima'])(
    '%s: ao sair da fase, não deixa nada na cena nem escutando',
    (kind) => {
      const scene = new Object3D();
      const events = new EventBus<GameEventMap>(vi.fn());
      const cancel = vi.fn();
      const on = vi.spyOn(events, 'on').mockReturnValue(cancel);
      const effect = create(kind, scene, events);
      expect(scene.children.length).toBeGreaterThan(0);
      effect.applyQuality?.(QUALITY.medium);
      effect.update?.(0.1, 1);
      effect.dispose();
      expect(scene.children).toHaveLength(0);
      expect(cancel).toHaveBeenCalledTimes(on.mock.calls.length);
    },
  );

  it('as pegadas só aparecem em chão macio, e somem', () => {
    const scene = new Object3D();
    const events = new EventBus<GameEventMap>(vi.fn());
    const prints = new Footprints(scene, events);
    const [mesh] = scene.children;
    events.publish({ ...step, footing: 'stone' });
    prints.update(0.1);
    expect(mesh?.visible).toBe(false);
    for (let i = 0; i < 200; i++) events.publish({ ...step, footing: 'sand' });
    prints.update(0.1);
    expect(mesh?.visible).toBe(true);
    prints.update(20);
    expect(mesh?.visible).toBe(false);
    expect(scene.children).toHaveLength(1);
  });

  it('com "menos movimento", cai metade das partículas do clima', () => {
    const scene = new Object3D();
    const weather = create('clima', scene, new EventBus<GameEventMap>(vi.fn()));
    const points = scene.children[0] as Points;
    const count = () => points.geometry.drawRange.count;
    weather.applyQuality?.(QUALITY.high);
    const all = count();
    weather.applyCalm?.(true);
    expect(count()).toBe(Math.ceil(all / 2));
    weather.applyCalm?.(false);
    expect(count()).toBe(all);
  });

  it('a poça não mede o fundo: colada no chão, ela sumiria inteira', () => {
    const water = (shoreMeters: number | null) =>
      createWaterMaterial({
        normal: new Texture(),
        color: 0,
        time: { value: 0 },
        depth: new SceneDepth(new Scene(), camera),
        waveMeters: 1,
        shoreMeters,
      });
    expect(water(null).defines).not.toHaveProperty('SHORE');
    expect(water(0.12).defines).toHaveProperty('SHORE');
  });

  it('a chama treme em torno do brilho normal', () => {
    const values = Array.from({ length: 500 }, (_, i) => flicker(i / 30));
    expect(Math.min(...values)).toBeGreaterThan(0.7);
    expect(Math.max(...values)).toBeLessThan(1.3);
  });
});

describe('Passos na animação', () => {
  const strikes = { left: 0.3, right: 0.8 };
  it('anuncia o pé que tocou o chão entre dois quadros, também na volta do ciclo', () => {
    expect(strikesBetween(strikes, 0.1, 0.25)).toEqual([]);
    expect(strikesBetween(strikes, 0.25, 0.35)).toEqual(['left']);
    expect(strikesBetween(strikes, 0.75, 0.05)).toEqual(['right']);
    expect(strikesBetween(strikes, 0.9, 0.4)).toEqual(['left']);
  });
  it('cada toque uma vez só', () => {
    let count = 0;
    for (let i = 0; i < 100; i++)
      count += strikesBetween(strikes, i / 100, ((i + 1) % 100) / 100).length;
    expect(count).toBe(2);
  });
});
