import { type IUniform, type Material } from 'three';
import { replaceOnce } from './replaceOnce';

/** O que o mundo deposita sobre qualquer material, sem trocar a textura dele. */
export interface SurfaceLayers {
  /** De 0 a 1: quanto o topo das peças fica coberto de neve. */
  readonly snow?: number | undefined;
  /** Altura da lava. O que está perto dela fica alaranjado. */
  readonly lavaHeight?: IUniform<number> | undefined;
}

const VERTEX_DECLARATIONS = /* glsl */ `
#include <common>
varying vec3 vLayerPosition;
varying vec3 vLayerNormal;
`;

const VERTEX_VALUES = /* glsl */ `
#include <project_vertex>
{
  vec4 layerPosition = vec4(transformed, 1.0);
  vec3 layerNormal = objectNormal;
  #ifdef USE_INSTANCING
    layerPosition = instanceMatrix * layerPosition;
    layerNormal = mat3(instanceMatrix) * layerNormal;
  #endif
  vLayerPosition = (modelMatrix * layerPosition).xyz;
  vLayerNormal = mat3(modelMatrix) * layerNormal;
}
`;

const FRAGMENT_DECLARATIONS = /* glsl */ `
#include <common>
varying vec3 vLayerPosition;
varying vec3 vLayerNormal;
uniform float layerSnow;
uniform float layerLavaHeight;
`;

// A neve se apoia nas faces viradas para cima. Metade da direção vem do relevo da textura, então
// ela se acumula nas saliências; o ruído quebra a linha reta da divisa.
const SNOW = /* glsl */ `
{
  vec3 bumpUp = inverseTransformDirection(normal, viewMatrix);
  float up = mix(normalize(vLayerNormal).y, bumpUp.y, 0.45);
  float patches = sin(vLayerPosition.x * 2.7 + sin(vLayerPosition.z * 1.9)) *
    sin(vLayerPosition.z * 3.1 + vLayerPosition.y * 2.0);
  float cover = smoothstep(0.42, 0.68, up + patches * 0.1) * layerSnow;
  // Nunca branco puro: a luz azulada do céu ainda precisa caber.
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.66, 0.71, 0.78), cover);
  roughnessFactor = mix(roughnessFactor, 0.85, cover);
}
`;

const LAVA_GLOW = /* glsl */ `
{
  float above = max(0.0, vLayerPosition.y - layerLavaHeight);
  float heat = exp(-above * 0.55);
  totalEmissiveRadiance += (diffuseColor.rgb * 5.0 + 0.04) * vec3(1.0, 0.24, 0.04) * heat;
}
`;

/** Soma as camadas ao que o material já faz. Sem camada nenhuma, não mexe nele. */
export function applyLayers(material: Material, { snow = 0, lavaHeight }: SurfaceLayers): void {
  if (snow === 0 && !lavaHeight) return;
  const before = material.onBeforeCompile.bind(material);
  const keyBefore = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    Object.assign(shader.uniforms, {
      layerSnow: { value: snow },
      layerLavaHeight: lavaHeight ?? { value: 0 },
    });
    shader.vertexShader = replaceOnce(
      shader.vertexShader,
      '#include <common>',
      VERTEX_DECLARATIONS,
    );
    shader.vertexShader = replaceOnce(
      shader.vertexShader,
      '#include <project_vertex>',
      VERTEX_VALUES,
    );
    shader.fragmentShader = replaceOnce(
      shader.fragmentShader,
      '#include <common>',
      FRAGMENT_DECLARATIONS,
    );
    // Depois do relevo e antes da luz: é aqui que cor e brilho próprio ainda podem mudar.
    shader.fragmentShader = replaceOnce(
      shader.fragmentShader,
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>${snow > 0 ? SNOW : ''}${lavaHeight ? LAVA_GLOW : ''}`,
    );
  };
  // O Three.js reaproveita shaders pelo texto da função acima, que é igual para todas as
  // combinações. Sem uma chave própria, uma pedra com neve usaria o shader da pedra com lava.
  const key = `${keyBefore}|neve:${String(snow > 0)}|lava:${String(lavaHeight !== undefined)}`;
  material.customProgramCacheKey = () => key;
}
