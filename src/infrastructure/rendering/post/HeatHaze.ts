import { Effect, EffectAttribute } from 'postprocessing';
import { Uniform } from 'three';

// O ar quente sobe: as ondas correm para cima. Perto da câmera, o jogador continua nítido.
const SHADER = /* glsl */ `
  uniform float strength;
  void mainUv(inout vec2 uv) {
    float far = smoothstep(14.0, 60.0, -getViewZ(readDepth(uv)));
    float low = 1.0 - smoothstep(0.35, 0.75, uv.y);
    vec2 wave = vec2(
      sin(uv.y * 95.0 - time * 5.0) + sin(uv.y * 41.0 - time * 3.1 + uv.x * 17.0),
      cos(uv.x * 63.0 + uv.y * 52.0 - time * 4.0)
    );
    uv += wave * vec2(0.00085, 0.0005) * strength * far * low;
  }
`;

/** Ar quente que treme ao longe. Só entorta a imagem pronta; não desenha nada. */
export class HeatHaze extends Effect {
  constructor(strength: number) {
    super('HeatHaze', SHADER, {
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map([['strength', new Uniform(strength)]]),
    });
  }
}
