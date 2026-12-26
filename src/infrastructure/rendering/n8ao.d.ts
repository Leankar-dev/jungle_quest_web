// O n8ao não publica tipos. Aqui está só a API pública que o jogo pode usar (versão 2.1.2).
declare module 'n8ao' {
  import type { Pass } from 'postprocessing';
  import type { Camera, Color, Material, Scene, WebGLRenderTarget } from 'three';

  export type N8AOQualityMode = 'Performance' | 'Low' | 'Medium' | 'High' | 'Ultra';
  export type N8AODisplayMode = 'Combined' | 'AO' | 'No AO' | 'Split' | 'Split AO';

  export interface N8AOConfiguration {
    aoSamples: number;
    aoRadius: number;
    denoiseSamples: number;
    denoiseRadius: number;
    denoiseIterations: number;
    distanceFalloff: number;
    intensity: number;
    color: Color;
    gammaCorrection: boolean;
    screenSpaceRadius: boolean;
    halfRes: boolean;
    transparencyAware: boolean;
  }

  /** Versão para o EffectComposer do pacote `postprocessing`. */
  export class N8AOPostPass extends Pass {
    constructor(scene: Scene, camera: Camera, width?: number, height?: number);
    readonly configuration: N8AOConfiguration;
    /** Interno. Declarado só porque precisamos liberá-lo: veja post/disposeOcclusion.ts. */
    readonly depthMipAtlas: {
      readonly target: WebGLRenderTarget | null;
      readonly quad: { readonly material: Material };
    };
    setQualityMode(mode: N8AOQualityMode): void;
    setDisplayMode(mode: N8AODisplayMode): void;
  }
}
