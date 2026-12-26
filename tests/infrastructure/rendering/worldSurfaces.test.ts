import { MeshStandardMaterial, Vector3, type WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { WORLD_IDS } from '@domain/shared/ids';
import { vec3 } from '@domain/shared/Vec3';
import { applyLayers } from '@infrastructure/rendering/materials/surfaceLayers';
import { createPatchGeometry } from '@infrastructure/rendering/scene/createPatch';
import { createRockGeometry } from '@infrastructure/rendering/scene/createRock';
import { themeOf } from '@infrastructure/rendering/themes/themes';

/** Só as linhas do shader do Three.js que as camadas usam como âncora. */
function compile(material: MeshStandardMaterial) {
  const shader = {
    uniforms: {},
    vertexShader: '#include <common>\n#include <project_vertex>',
    fragmentShader: '#include <common>\n#include <emissivemap_fragment>',
  };
  material.onBeforeCompile(
    shader as unknown as Parameters<MeshStandardMaterial['onBeforeCompile']>[0],
    null as unknown as WebGLRenderer,
  );
  return shader;
}

describe('Camadas sobre os materiais', () => {
  it('sem neve nem lava, o material fica como estava', () => {
    const material = new MeshStandardMaterial();
    const key = material.customProgramCacheKey();
    applyLayers(material, {});
    expect(material.customProgramCacheKey()).toBe(key);
    expect(compile(material).fragmentShader).not.toContain('layerSnow');
  });

  it('neve e lava viram shaders diferentes, e a altura da lava é compartilhada', () => {
    const [snowy, hot] = [new MeshStandardMaterial(), new MeshStandardMaterial()];
    const lavaHeight = { value: -3 };
    applyLayers(snowy, { snow: 1 });
    applyLayers(hot, { lavaHeight });
    expect(snowy.customProgramCacheKey()).not.toBe(hot.customProgramCacheKey());
    expect(compile(snowy).fragmentShader).toContain('cover');
    expect(compile(hot).fragmentShader).toContain('heat');
    expect(compile(hot).uniforms).toMatchObject({ layerLavaHeight: lavaHeight });
  });
});

describe('Formas dos mundos', () => {
  it('a mancha é opaca no meio, some na borda e fica logo acima do chão', () => {
    const area = { x: 10, y: 2, z: -5, width: 6, depth: 4 };
    const geometry = createPatchGeometry(area, 4);
    const position = geometry.getAttribute('position');
    const color = geometry.getAttribute('color');
    for (let i = 0; i < position.count; i++) {
      const [x, z] = [position.getX(i) - area.x, position.getZ(i) - area.z];
      const toEdge = Math.min(3 - Math.abs(x), 2 - Math.abs(z));
      if (toEdge < 0.01) expect(color.getW(i)).toBe(0);
      if (toEdge > 1.3) expect(color.getW(i)).toBe(1);
      expect(position.getY(i)).toBeCloseTo(2, 1);
    }
  });

  it('a pedra ondula menos de meio metro: o colisor continua sendo a caixa', () => {
    const geometry = createRockGeometry(vec3(8, 6, 4), 2, new Vector3(3, 1, -7));
    geometry.computeBoundingBox();
    const size = geometry.boundingBox?.getSize(new Vector3()) ?? new Vector3();
    expect(Math.abs(size.x - 8)).toBeLessThan(1);
    expect(Math.abs(size.y - 6)).toBeLessThan(1);
    expect(Math.abs(size.z - 4)).toBeLessThan(1);
  });
});

describe('Temas', () => {
  it('cada mundo tem o seu, e a tempestade só muda o que declara', () => {
    const themes = WORLD_IDS.map((world) => themeOf(world, false));
    expect(new Set(themes.map(({ hdri }) => hdri)).size).toBe(4);
    const [calm, storm] = [themeOf('desert', false), themeOf('desert', true)];
    expect(storm.fog.density).toBeGreaterThan(calm.fog.density);
    expect(storm.terrain).toBe(calm.terrain);
    expect(themeOf('forest', true).fog).toEqual(themeOf('forest', false).fog);
  });
});
