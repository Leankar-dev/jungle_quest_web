import { DirectionalLight, Matrix4, Quaternion, type Scene, Vector3 } from 'three';
import { type QualitySettings } from '../quality';
import { type WorldTheme } from '../themes/WorldTheme';
import { SHADOW_ONLY_LAYER } from '../scene/layers';
import { snapToShadowGrid } from './snapToShadowGrid';

const DISTANCE = 60;

export class SunLight {
  private readonly light: DirectionalLight;
  private readonly rotation: Quaternion;
  private readonly offset: Vector3;
  private readonly snapped = new Vector3();
  private texelMeters = 1;

  constructor(scene: Scene, theme: WorldTheme['sun'], direction: Vector3) {
    this.light = new DirectionalLight(theme.color, theme.intensity);
    this.light.castShadow = true;
    this.light.shadow.camera.layers.enable(SHADOW_ONLY_LAYER);
    this.light.shadow.normalBias = 0.03;
    this.light.shadow.bias = -0.0004;
    this.light.shadow.radius = 2.5;
    this.offset = direction.clone().multiplyScalar(DISTANCE);
    this.rotation = new Quaternion().setFromRotationMatrix(
      new Matrix4().lookAt(this.offset, new Vector3(), new Vector3(0, 1, 0)),
    );
    scene.add(this.light, this.light.target);
  }

  applyQuality({ shadowMapSize, shadowArea }: QualitySettings): void {
    const { shadow } = this.light;
    const half = shadowArea / 2;
    Object.assign(shadow.camera, { left: -half, right: half, top: half, bottom: -half });
    shadow.camera.near = 1;
    shadow.camera.far = DISTANCE * 2;
    shadow.camera.updateProjectionMatrix();
    this.texelMeters = shadowArea / shadowMapSize;
    if (shadow.mapSize.x === shadowMapSize) return;
    shadow.mapSize.set(shadowMapSize, shadowMapSize);
    // O mapa antigo tem outro tamanho: libere-o, e o Three.js cria o novo.
    shadow.dispose();
    shadow.map = null;
  }

  /** A sombra cobre só a região ao redor do foco, com mais detalhe do que o mundo todo teria. */
  follow(focus: Vector3): void {
    snapToShadowGrid(focus, this.rotation, this.texelMeters, this.snapped);
    this.light.target.position.copy(this.snapped);
    this.light.position.copy(this.snapped).add(this.offset);
  }

  dispose(): void {
    this.light.removeFromParent();
    this.light.target.removeFromParent();
    this.light.dispose();
  }
}
