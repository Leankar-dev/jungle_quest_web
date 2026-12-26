import { N8AOPostPass } from 'n8ao';
import {
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import { HalfFloatType, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import { type QualitySettings } from '../quality';
import { HalfBloom } from './HalfBloom';
import { HeatHaze } from './HeatHaze';
import { disposeOcclusion } from './disposeOcclusion';

/**
 * A ordem importa: oclusão e brilho trabalham com a luz real (valores acima de 1, por isso
 * HalfFloat); só no fim o tone mapping a comprime para o que o monitor mostra.
 */
export class PostProcessing {
  private readonly composer: EffectComposer;
  private readonly occlusion: N8AOPostPass;
  /** O último passe, com e sem brilho: só um dos dois é desenhado. */
  private readonly glowing: EffectPass;
  private readonly plain: EffectPass;
  private readonly heat: EffectPass | null;
  private heatAllowed = false;
  private calm = false;
  private occlusionAllowed = true;
  private occlusionWanted = true;

  constructor(
    renderer: WebGLRenderer,
    scene: Scene,
    camera: PerspectiveCamera,
    /** Quanto o ar quente deste mundo entorta a imagem. */
    heat = 0,
  ) {
    this.composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType });
    this.composer.addPass(new RenderPass(scene, camera));

    this.occlusion = new N8AOPostPass(scene, camera);
    this.occlusion.setQualityMode('Medium');
    this.occlusion.configuration.aoRadius = 1.6;
    this.occlusion.configuration.distanceFalloff = 1;
    this.occlusion.configuration.intensity = 3;
    // Não é o último passo: quem converte para as cores do monitor é o tone mapping.
    this.occlusion.configuration.gammaCorrection = false;
    this.composer.addPass(this.occlusion);

    // Entortar a imagem não combina com a suavização das bordas: precisa vir antes dela.
    this.heat = heat > 0 ? new EffectPass(camera, new HeatHaze(heat)) : null;
    if (this.heat) this.composer.addPass(this.heat);

    // Tudo em um passe: cada passe a mais lê e escreve a tela inteira outra vez.
    const finish = () => [
      new ToneMappingEffect({ mode: ToneMappingMode.AGX }),
      new VignetteEffect({ offset: 0.3, darkness: 0.42 }),
    ];
    this.plain = new EffectPass(camera, new SMAAEffect({ preset: SMAAPreset.LOW }), ...finish());
    this.glowing = new EffectPass(
      camera,
      new SMAAEffect({ preset: SMAAPreset.LOW }),
      new HalfBloom(),
      ...finish(),
    );
    this.composer.addPass(this.plain);
    this.composer.addPass(this.glowing);
  }

  applyQuality({ ambientOcclusion, bloom, heatHaze }: QualitySettings): void {
    this.occlusionAllowed = ambientOcclusion;
    this.glowing.enabled = this.glowing.renderToScreen = bloom;
    this.plain.enabled = this.plain.renderToScreen = !bloom;
    this.heatAllowed = heatHaze;
    this.updateHeat();
    this.updateOcclusion();
  }

  setCalm(calm: boolean): void {
    this.calm = calm;
    this.updateHeat();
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

  private updateHeat(): void {
    if (this.heat) this.heat.enabled = this.heatAllowed && !this.calm;
  }

  private updateOcclusion(): void {
    this.occlusion.enabled = this.occlusionAllowed && this.occlusionWanted;
  }
}
