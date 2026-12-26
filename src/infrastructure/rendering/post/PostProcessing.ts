import { N8AOPostPass } from 'n8ao';
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import { HalfFloatType, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import { type QualitySettings } from '../quality';
import { disposeOcclusion } from './disposeOcclusion';

/**
 * A ordem importa: oclusão e brilho trabalham com a luz real (valores acima de 1, por isso
 * HalfFloat); só no fim o tone mapping a comprime para o que o monitor mostra.
 */
export class PostProcessing {
  private readonly composer: EffectComposer;
  private readonly occlusion: N8AOPostPass;
  private readonly bloom: EffectPass;
  private occlusionAllowed = true;
  private occlusionWanted = true;

  constructor(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    this.composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType });
    this.composer.addPass(new RenderPass(scene, camera));

    this.occlusion = new N8AOPostPass(scene, camera);
    this.occlusion.configuration.aoRadius = 1.6;
    this.occlusion.configuration.distanceFalloff = 1;
    this.occlusion.configuration.intensity = 3;
    // Não é o último passo: quem converte para as cores do monitor é o tone mapping.
    this.occlusion.configuration.gammaCorrection = false;
    this.composer.addPass(this.occlusion);

    this.bloom = new EffectPass(
      camera,
      new BloomEffect({ luminanceThreshold: 1, mipmapBlur: true, intensity: 0.45, radius: 0.75 }),
    );
    this.composer.addPass(this.bloom);

    this.composer.addPass(
      new EffectPass(
        camera,
        new SMAAEffect(),
        new ToneMappingEffect({ mode: ToneMappingMode.AGX }),
        new VignetteEffect({ offset: 0.3, darkness: 0.42 }),
      ),
    );
  }

  applyQuality({ ambientOcclusion, bloom }: QualitySettings): void {
    this.occlusionAllowed = ambientOcclusion !== 'off';
    this.occlusion.configuration.halfRes = ambientOcclusion === 'half';
    this.occlusion.setQualityMode(ambientOcclusion === 'full' ? 'Medium' : 'Performance');
    this.bloom.enabled = bloom;
    this.updateOcclusion();
  }

  setOcclusion(enabled: boolean): void {
    this.occlusionWanted = enabled;
    this.updateOcclusion();
  }

  setSize(width: number, height: number): void {
    this.composer.setSize(width, height);
  }

  render(deltaSeconds: number): void {
    this.composer.render(deltaSeconds);
  }

  dispose(): void {
    disposeOcclusion(this.occlusion);
    this.composer.dispose();
  }

  private updateOcclusion(): void {
    this.occlusion.enabled = this.occlusionAllowed && this.occlusionWanted;
  }
}
