import { type PerspectiveCamera, type Scene, Vector3, type WebGLRenderer } from 'three';
import { type ThreeAssetLoader, type ThreeBundle, hdriOf } from '../assets/threeAssets';
import { Environment } from '../lighting/Environment';
import { SunLight } from '../lighting/SunLight';
import { type QualitySettings } from '../quality';
import { type WorldTheme } from '../themes/WorldTheme';

export interface StageContext {
  readonly renderer: WebGLRenderer;
  readonly assets: ThreeAssetLoader;
  readonly camera: PerspectiveCamera;
  readonly onProgress: (fraction: number) => void;
}

/** O que o Stage precisa saber de cada peça do cenário. */
export interface StageContent {
  /** `alpha` (0 a 1): quanto do próximo passo da simulação já passou. Veja o GameLoop. */
  readonly update?: (deltaSeconds: number, alpha: number) => void;
  readonly applyQuality?: (quality: QualitySettings) => void;
  readonly dispose: () => void;
}

/**
 * Uma cena pronta: céu, sol e conteúdo. Quem cria algo de GPU registra aqui com `add`, e
 * `dispose` libera tudo de uma vez. É o que impede a memória de crescer a cada troca de fase.
 */
export class Stage {
  /** Ponto que a sombra acompanha. */
  readonly focus = new Vector3();
  private readonly environment: Environment;
  private readonly sun: SunLight;
  private readonly contents: StageContent[] = [];

  constructor(
    renderer: WebGLRenderer,
    readonly scene: Scene,
    readonly theme: WorldTheme,
    private readonly bundle: ThreeBundle,
  ) {
    this.environment = new Environment(renderer, scene, hdriOf(bundle, theme.hdri), theme);
    this.sun = new SunLight(scene, theme.sun, this.environment.sunDirection);
  }

  add(content: StageContent): void {
    this.contents.push(content);
  }

  update(deltaSeconds: number, alpha: number): void {
    for (const content of this.contents) content.update?.(deltaSeconds, alpha);
    this.sun.follow(this.focus);
  }

  applyQuality(quality: QualitySettings): void {
    this.sun.applyQuality(quality);
    for (const content of this.contents) content.applyQuality?.(quality);
  }

  setFog(enabled: boolean): void {
    this.environment.setFog(enabled);
  }

  /** 0 a 1: quanto da tempestade deste mundo já chegou. */
  setStorm(strength: number): void {
    this.environment.setStorm(strength);
  }

  setSkyLight(enabled: boolean): void {
    this.environment.setSkyLight(enabled);
  }

  dispose(): void {
    for (const content of this.contents.toReversed()) content.dispose();
    this.sun.dispose();
    this.environment.dispose();
    this.bundle.release();
  }
}
