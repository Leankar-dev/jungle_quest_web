import { MeshStandardMaterial, ShaderChunk, type Texture } from 'three';
import { replaceOnce } from './replaceOnce';

export interface SurfaceTextures {
  readonly color: Texture;
  readonly normal: Texture;
  readonly arm: Texture;
}

const VERTEX_DECLARATIONS = /* glsl */ `
#include <common>
varying vec3 vTerrainPosition;
varying float vTerrainUp;
`;

const VERTEX_POSITION = /* glsl */ `
#include <begin_vertex>
vTerrainPosition = position;
vTerrainUp = normal.y;
`;

const FRAGMENT_DECLARATIONS = /* glsl */ `
#include <common>
uniform sampler2D rockColorMap;
uniform sampler2D rockNormalMap;
uniform sampler2D rockArmMap;
uniform sampler2D noiseMap;
varying vec3 vTerrainPosition;
varying float vTerrainUp;
float terrainRock;
float terrainNoise;

// Só lê a imagem que vai aparecer: quase todo ponto é só chão ou só rocha. Dentro de um "if", a
// placa não sabe calcular a nitidez sozinha: por isso o textureGrad.
vec4 terrainSample(sampler2D ground, sampler2D rock, vec2 uv) {
  vec2 dx = dFdx(uv);
  vec2 dy = dFdy(uv);
  vec4 value = vec4(0.0);
  if (terrainRock < 0.99) value += textureGrad(ground, uv, dx, dy) * (1.0 - terrainRock);
  if (terrainRock > 0.01) value += textureGrad(rock, uv * 0.6, dx * 0.6, dy * 0.6) * terrainRock;
  return value;
}

// A cor é lida em duas escalas, misturadas pelo ruído: a repetição da textura deixa de aparecer.
vec4 terrainColor(sampler2D ground, sampler2D rock, vec2 uv) {
  vec4 near = terrainSample(ground, rock, uv);
  float wide = smoothstep(0.35, 0.65, terrainNoise) * 0.4 * (1.0 - terrainRock);
  return mix(near, texture2D(ground, uv.yx * 0.43 + 0.37), wide);
}
`;

const FRAGMENT_START = /* glsl */ `
terrainNoise = texture2D(noiseMap, vTerrainPosition.xz / 43.0).r;
float terrainDetail = texture2D(noiseMap, vTerrainPosition.xz / 7.0).r;
// Quanto mais inclinado, mais rocha; o ruído deixa a divisa irregular.
terrainRock = smoothstep(0.86, 0.72, vTerrainUp + (terrainDetail - 0.5) * 0.16);
`;

/** Chão e rocha no mesmo material. A geometria precisa estar em metros e sem transformação. */
export function createTerrainMaterial(
  ground: SurfaceTextures,
  rock: SurfaceTextures,
  noise: Texture,
): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    map: ground.color,
    normalMap: ground.normal,
    roughnessMap: ground.arm,
    aoMap: ground.arm,
    metalness: 0,
  });

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      rockColorMap: { value: rock.color },
      rockNormalMap: { value: rock.normal },
      rockArmMap: { value: rock.arm },
      noiseMap: { value: noise },
    });
    shader.vertexShader = replaceOnce(
      shader.vertexShader,
      '#include <common>',
      VERTEX_DECLARATIONS,
    );
    shader.vertexShader = replaceOnce(
      shader.vertexShader,
      '#include <begin_vertex>',
      VERTEX_POSITION,
    );

    const replacements: readonly (readonly [string, string])[] = [
      ['#include <common>', FRAGMENT_DECLARATIONS],
      [
        '#include <map_fragment>',
        FRAGMENT_START +
          replaceOnce(
            ShaderChunk.map_fragment,
            'texture2D( map, vMapUv )',
            'terrainColor(map, rockColorMap, vMapUv)',
          ) +
          '\ndiffuseColor.rgb *= mix(0.55, 1.05, terrainNoise);',
      ],
      [
        '#include <roughnessmap_fragment>',
        replaceOnce(
          ShaderChunk.roughnessmap_fragment,
          'texture2D( roughnessMap, vRoughnessMapUv )',
          'terrainSample(roughnessMap, rockArmMap, vRoughnessMapUv)',
        ),
      ],
      [
        '#include <normal_fragment_maps>',
        // A primeira ocorrência é a do espaço do objeto, que este material não usa.
        ShaderChunk.normal_fragment_maps.replaceAll(
          'texture2D( normalMap, vNormalMapUv )',
          'terrainSample(normalMap, rockNormalMap, vNormalMapUv)',
        ),
      ],
      [
        '#include <aomap_fragment>',
        // A oclusão está na mesma imagem da aspereza, que acabou de ser lida.
        replaceOnce(ShaderChunk.aomap_fragment, 'texture2D( aoMap, vAoMapUv )', 'texelRoughness'),
      ],
    ];
    for (const [search, replacement] of replacements) {
      shader.fragmentShader = replaceOnce(shader.fragmentShader, search, replacement);
    }
  };
  return material;
}
