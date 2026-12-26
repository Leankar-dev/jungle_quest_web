import { type IUniform, type MeshStandardMaterial } from 'three';
import { replaceOnce } from './replaceOnce';

/** Apagada, a runa ainda se deixa ver: é ela que diz "aqui há um checkpoint". */
const OFF = 0.1;

/** Acende a runa de baixo para cima. `lit` vai de 0 (apagada) a 1 (acesa inteira). */
export function applyRuneLight(material: MeshStandardMaterial, lit: IUniform<number>): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.runeLit = lit;
    shader.vertexShader = replaceOnce(
      shader.vertexShader,
      '#include <common>',
      '#include <common>\nvarying float vRuneHeight;',
    );
    shader.vertexShader = replaceOnce(
      shader.vertexShader,
      '#include <begin_vertex>',
      // A peça vai de -1 a 1.
      '#include <begin_vertex>\nvRuneHeight = position.y * 0.5 + 0.5;',
    );
    shader.fragmentShader = replaceOnce(
      shader.fragmentShader,
      '#include <common>',
      '#include <common>\nvarying float vRuneHeight;\nuniform float runeLit;',
    );
    shader.fragmentShader = replaceOnce(
      shader.fragmentShader,
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
{
  float front = runeLit * 1.2;
  float on = 1.0 - smoothstep(front - 0.18, front, vRuneHeight);
  // Uma linha mais clara sobe na frente da luz.
  float edge = on * smoothstep(front - 0.4, front - 0.1, vRuneHeight) * step(runeLit, 0.999);
  totalEmissiveRadiance *= mix(${OFF.toFixed(2)}, 1.0, on) + edge * 1.5;
}`,
    );
  };
}
