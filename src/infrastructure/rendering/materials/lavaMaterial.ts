import { ShaderMaterial, type Texture, UniformsLib, UniformsUtils } from 'three';

export interface LavaTextures {
  readonly color: Texture;
  readonly emissive: Texture;
  readonly noise: Texture;
}

const VERTEX = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying vec2 vPlace;
varying float vEdge;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vPlace = world.xz;
  #ifdef USE_COLOR_ALPHA
    vEdge = color.a;
  #else
    vEdge = 1.0;
  #endif
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

// Duas camadas em tamanhos e direções diferentes: nenhuma se repete junto com a outra.
const FRAGMENT = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform sampler2D colorMap;
uniform sampler2D emissiveMap;
uniform sampler2D noiseMap;
uniform float time;
varying vec2 vPlace;
varying float vEdge;
void main() {
  float swirl = texture2D(noiseMap, vPlace / 23.0 + time * 0.006).r;
  vec2 bend = vec2(swirl - 0.5, 0.5 - swirl) * 0.35;
  vec2 crust = vPlace / 11.0 + vec2(time * 0.008, time * 0.005) + bend;
  vec2 deep = vPlace.yx / 19.0 + vec2(-time * 0.006, time * 0.009) - bend;
  vec3 cracks = texture2D(emissiveMap, crust).rgb + texture2D(emissiveMap, deep).rgb * 0.55;
  // O tone mapping (AgX) desbota cores fortes: um laranja só, muito claro, viraria salmão. Por isso
  // a borda é escura e saturada, e só o miolo da fenda, quase amarelo, passa de 1.
  float core = smoothstep(0.12, 0.45, cracks.g);
  vec3 glow = vec3(0.95, 0.1, 0.0) * cracks.r + vec3(3.4, 1.9, 0.12) * core * cracks.g * 1.6;
  vec3 rock = texture2D(colorMap, crust).rgb;
  float pulse = 0.85 + 0.15 * sin(time * 1.1 + swirl * 9.0);
  // Onde a crosta encontra a pedra, ela racha e brilha mais.
  float rim = 1.0 + (1.0 - smoothstep(0.1, 0.9, vEdge)) * 0.8;
  gl_FragColor = vec4(rock * vec3(0.3, 0.16, 0.12) + glow * pulse * rim, smoothstep(0.0, 0.6, vEdge));
  #include <fog_fragment>
}
`;

/** A lava brilha sozinha: nem o sol nem a sombra a alteram. */
export function createLavaMaterial(
  { color, emissive, noise }: LavaTextures,
  time: { value: number },
  hasSoftEdge: boolean,
): ShaderMaterial {
  const material = new ShaderMaterial({
    uniforms: UniformsUtils.clone(UniformsLib.fog),
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    fog: true,
    vertexColors: hasSoftEdge,
    transparent: hasSoftEdge,
  });
  // Fora do `clone`: ele copiaria o relógio, e as cópias ficariam paradas.
  Object.assign(material.uniforms, {
    colorMap: { value: color },
    emissiveMap: { value: emissive },
    noiseMap: { value: noise },
    time,
  });
  return material;
}
