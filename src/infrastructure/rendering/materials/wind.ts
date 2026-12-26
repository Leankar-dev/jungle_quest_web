import { type IUniform, type Material } from 'three';
import { replaceOnce } from './replaceOnce';

export interface Wind {
  /** Segundos. Um só objeto para todas as plantas: atualizar aqui move todas. */
  readonly time: IUniform<number>;
  /** Quanto o topo da planta se desloca, em fração da altura dela. */
  readonly strength: number;
}

const DECLARATIONS = /* glsl */ `
#include <common>
uniform float windTime;
uniform float windReach;
uniform float windHeight;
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
}
`;

/** Precisa ir também no material da sombra, senão a planta balança e a sombra não. */
export function applyWind(material: Material, wind: Wind, heightMeters: number): void {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      windTime: wind.time,
      windReach: { value: wind.strength * heightMeters },
      windHeight: { value: heightMeters },
    });
    shader.vertexShader = replaceOnce(shader.vertexShader, '#include <common>', DECLARATIONS);
    shader.vertexShader = replaceOnce(shader.vertexShader, '#include <begin_vertex>', SWAY);
  };
}
