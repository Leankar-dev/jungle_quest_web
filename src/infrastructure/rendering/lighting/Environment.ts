import {
  Color,
  type DataTexture,
  FogExp2,
  MathUtils,
  PMREMGenerator,
  type Scene,
  Vector3,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { type WorldTheme } from '../themes/WorldTheme';
import { findSunDirection, skyFromHdri } from './findSunDirection';

const STORM_COLOR = new Color();

/** Céu, luz do céu e névoa. */
export class Environment {
  /** Já girada como o céu e com a elevação mínima do tema. */
  readonly sunDirection: Vector3;
  private readonly lightMap: WebGLRenderTarget;
  private readonly fog: FogExp2;
  private readonly calmFog: Color;
  private hasFog = true;
  private storm = 0;

  constructor(
    renderer: WebGLRenderer,
    private readonly scene: Scene,
    hdri: DataTexture,
    private readonly theme: WorldTheme,
  ) {
    // PMREM: versões cada vez mais borradas do céu, para superfícies ásperas refletirem certo.
    const generator = new PMREMGenerator(renderer);
    this.lightMap = generator.fromEquirectangular(hdri);
    generator.dispose();

    const found = findSunDirection(skyFromHdri(hdri));
    const azimuth = MathUtils.degToRad(theme.sun.azimuth);
    const skyRotation = Math.atan2(found.z, found.x) - azimuth;
    const elevation = Math.max(
      Math.asin(MathUtils.clamp(found.y, -1, 1)),
      MathUtils.degToRad(theme.sun.minElevation),
    );
    this.sunDirection = new Vector3(
      Math.cos(elevation) * Math.cos(azimuth),
      Math.sin(elevation),
      Math.cos(elevation) * Math.sin(azimuth),
    );

    this.calmFog = new Color(theme.fog.color);
    this.fog = new FogExp2(new Color(theme.fog.color), theme.fog.density);
    scene.background = theme.hidesSky ? this.fog.color : hdri;
    scene.backgroundIntensity = theme.backgroundIntensity;
    scene.backgroundRotation.y = skyRotation;
    scene.environment = this.lightMap.texture;
    scene.environmentIntensity = theme.environmentIntensity;
    scene.environmentRotation.y = skyRotation;
    scene.fog = this.fog;
  }

  setFog(enabled: boolean): void {
    this.hasFog = enabled;
    this.mixFog();
  }

  /** 0 a 1: da névoa do mundo até a da tempestade dele. */
  setStorm(strength: number): void {
    if (strength === this.storm) return;
    this.storm = strength;
    this.mixFog();
  }

  setSkyLight(enabled: boolean): void {
    this.scene.environmentIntensity = enabled ? this.theme.environmentIntensity : 0;
  }

  dispose(): void {
    this.scene.background = null;
    this.scene.environment = null;
    this.scene.fog = null;
    this.lightMap.dispose();
  }

  private mixFog(): void {
    const { fog, storm } = this.theme;
    const target = storm?.fog ?? fog;
    this.fog.color.copy(this.calmFog).lerp(STORM_COLOR.setHex(target.color), this.storm);
    const density = MathUtils.lerp(fog.density, target.density, this.storm);
    // Densidade zero, em vez de remover: tirar a névoa recompilaria todos os materiais.
    this.fog.density = this.hasFog ? density : 0;
  }
}
