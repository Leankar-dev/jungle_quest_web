import { type IUniform, type Material, type Vector3 } from 'three';
import { replaceOnce } from './replaceOnce';

export interface Wind {
  /** Segundos. Um só objeto para todas as plantas: atualizar aqui move todas. */
  readonly time: IUniform<number>;
  /** Quanto o topo da planta se desloca, em fração da altura dela. */
  readonly strength: number;
  /** Quem passa e a dobra. Árvores não cedem: sem isto, a planta só balança. */
  readonly visitor?: IUniform<Vector3>;
}

const DECLARATIONS = /* glsl */ `
#include <common>
uniform float windTime;
uniform float windReach;
uniform float windHeight;
#ifdef BENDS
  uniform vec3 windVisitor;
#endif
`;

const SWAY = /* glsl */ `
#include <begin_vertex>
{
  #ifdef USE_INSTANCING
    vec2 plant = instanceMatrix[3].xz;
  #else
    vec2 plant = vec2(0.0);
  #endif
  // A raiz não se mexe; o balanço cresce com a altura.
  float bend = pow(clamp(position.y / windHeight, 0.0, 1.0), 1.5) * windReach;
  float phase = windTime * 1.3 + plant.x * 0.35 + plant.y * 0.5;
  float flutter = sin(windTime * 4.1 + (position.x + position.z) * 5.0 + plant.x) * 0.18;
  transformed.x += bend * (sin(phase) * 0.7 + sin(phase * 2.3) * 0.3 + flutter);
  transformed.z += bend * (cos(phase * 0.8) * 0.5 + flutter);
  #if defined(BENDS) && defined(USE_INSTANCING)
    // O jogador no espaço da planta: girada ou maior, ela cede para o lado certo.
    vec3 offset = windVisitor - instanceMatrix[3].xyz;
    float size = length(instanceMatrix[0].xyz);
    vec2 away = -vec2(dot(instanceMatrix[0].xyz, offset), dot(instanceMatrix[2].xyz, offset)) / (size * size);
    float meters = length(offset.xz);
    float push = (1.0 - smoothstep(0.25, 1.15, meters)) * step(abs(offset.y), 1.5);
    float lean = clamp(position.y / windHeight, 0.0, 1.0) * push * windHeight * 0.55;
    transformed.xz += normalize(away + 0.0001) * lean;
    transformed.y -= lean * 0.45;
  #endif
}
`;

/** Precisa ir também no material da sombra, senão a planta balança e a sombra não. */
export function applyWind(material: Material, wind: Wind, heightMeters: number): void {
  const { visitor } = wind;
  if (visitor) material.defines = { ...material.defines, BENDS: '' };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      windTime: wind.time,
      windReach: { value: wind.strength * heightMeters },
      windHeight: { value: heightMeters },
      ...(visitor ? { windVisitor: visitor } : {}),
    });
    shader.vertexShader = replaceOnce(shader.vertexShader, '#include <common>', DECLARATIONS);
    shader.vertexShader = replaceOnce(shader.vertexShader, '#include <begin_vertex>', SWAY);
  };
}
