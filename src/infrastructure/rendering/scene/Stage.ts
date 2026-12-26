import {
  type PerspectiveCamera,
  RepeatWrapping,
  type Scene,
  type Texture,
  Vector3,
  type WebGLRenderer,
} from 'three';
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
  /** "Menos movimento": o que só enfeita fica mais lento e mais raro. */
  readonly applyCalm?: (calm: boolean) => void;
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

  /** Para onde fica o sol. */
  get sunDirection(): Vector3 {
    return this.environment.sunDirection;
  }

  add(content: StageContent): void {
    this.contents.push(content);
  }

  update(deltaSeconds: number, alpha: number): void {
    for (const content of this.contents) content.update?.(deltaSeconds, alpha);
    this.sun.follow(this.focus);
  }

  applyQuality(quality: QualitySettings): void {
    for (const asset of this.bundle.all) {
      if (asset.kind === 'texture') sharpen(asset.texture, quality.anisotropy);
    }
    this.sun.applyQuality(quality);
    for (const content of this.contents) content.applyQuality?.(quality);
  }

  applyCalm(calm: boolean): void {
    for (const content of this.contents) content.applyCalm?.(calm);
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

/** Só o que se repete pelo chão e pelas paredes: partícula não é vista de lado. */
function sharpen(texture: Texture, anisotropy: number): void {
  if (texture.wrapS !== RepeatWrapping || texture.anisotropy === anisotropy) return;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
}
