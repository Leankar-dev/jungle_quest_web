import { type IUniform, MeshStandardMaterial, type Texture } from 'three';
import { SOFT_EDGE, type SceneDepth } from '../scene/SceneDepth';
import { replaceOnce } from './replaceOnce';

export interface WaterOptions {
  readonly normal: Texture;
  readonly color: number;
  readonly time: IUniform<number>;
  readonly depth: SceneDepth;
  /** Tamanho de uma onda, em metros. */
  readonly waveMeters: number;
  /** Mais rasa que isto, a água some na margem. Nulo: a malha já traz a borda pronta. */
  readonly shoreMeters: number | null;
}

/**
 * Água parada. O reflexo do céu já vem do `MeshStandardMaterial`, que ilumina tudo com o HDRI: basta
 * ser lisa. Duas camadas do mesmo relevo, em direções opostas, viram ondas que nunca se repetem.
 */
export function createWaterMaterial(options: WaterOptions): MeshStandardMaterial {
  const { normal, color, time, depth, waveMeters, shoreMeters } = options;
  const material = new MeshStandardMaterial({
    color,
    normalMap: normal,
    roughness: 0.07,
    metalness: 0,
    envMapIntensity: 1.5,
    transparent: true,
    depthWrite: false,
  });
  if (shoreMeters !== null) material.defines = { ...material.defines, SHORE: '' };
  material.normalScale.setScalar(0.35);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, depth.uniforms, {
      waterTime: time,
      waveMeters: { value: waveMeters },
      shoreMeters: { value: shoreMeters ?? 1 },
    });
    shader.vertexShader = replaceOnce(
      shader.vertexShader,
      '#include <common>',
      '#include <common>\nvarying vec2 vWater;',
    );
    shader.vertexShader = replaceOnce(
      shader.vertexShader,
      '#include <project_vertex>',
      '#include <project_vertex>\nvWater = (modelMatrix * vec4(transformed, 1.0)).xz;',
    );
    shader.fragmentShader = replaceOnce(
      shader.fragmentShader,
      '#include <common>',
      `#include <common>\nvarying vec2 vWater;\nuniform float waterTime;\nuniform float waveMeters;\nuniform float shoreMeters;\n${SOFT_EDGE}`,
    );
    shader.fragmentShader = replaceOnce(
      shader.fragmentShader,
      '#include <normal_fragment_maps>',
      `{
  vec2 place = vWater / waveMeters;
  vec3 one = texture2D(normalMap, place + waterTime * vec2(0.021, 0.013)).xyz * 2.0 - 1.0;
  vec3 two = texture2D(normalMap, place.yx * 0.63 - waterTime * vec2(0.016, 0.024)).xyz * 2.0 - 1.0;
  vec2 slope = (one.xy + two.xy) * normalScale;
  // A água é sempre deitada: o relevo inclina o "para cima" do mundo.
  normal = normalize((viewMatrix * vec4(slope.x, 1.0, slope.y, 0.0)).xyz);
}`,
    );
    shader.fragmentShader = replaceOnce(
      shader.fragmentShader,
      '#include <opaque_fragment>',
      `{
  // De lado reflete o céu; de cima deixa ver o fundo. Na margem, some aos poucos.
  float facing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  diffuseColor.a *= mix(0.96, 0.62, facing);
  #ifdef SHORE
    diffuseColor.a *= softEdge(-vViewPosition.z, shoreMeters);
  #endif
}
#include <opaque_fragment>`,
    );
  };
  return material;
}
