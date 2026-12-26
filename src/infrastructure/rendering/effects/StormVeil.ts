import { BackSide, Mesh, MeshBasicMaterial, type PerspectiveCamera, SphereGeometry } from 'three';
import { type Stage, type StageContent } from '../scene/Stage';

const RADIUS = 0.9;

/**
 * A tempestade que chega no meio da luta. A névoa engrossa no cenário, mas não alcança a imagem do
 * céu: esta esfera, da cor da névoa, cobre o céu aos poucos em vez de trocá-lo de repente.
 */
export class StormVeil implements StageContent {
  private readonly geometry = new SphereGeometry(1, 24, 12);
  private readonly material = new MeshBasicMaterial({
    side: BackSide,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  private readonly mesh = new Mesh(this.geometry, this.material);

  constructor(
    private readonly stage: Stage,
    private readonly camera: PerspectiveCamera,
    private readonly strength: () => number,
  ) {
    this.material.color.setHex((stage.theme.storm?.fog ?? stage.theme.fog).color);
    // Antes das outras transparências: a poeira aparece na frente dela.
    this.mesh.renderOrder = -1;
    stage.scene.add(this.mesh);
  }

  update(): void {
    const strength = this.strength();
    this.stage.setStorm(strength);
    this.mesh.visible = strength > 0;
    this.material.opacity = strength;
    this.mesh.position.copy(this.camera.position);
    this.mesh.scale.setScalar(this.camera.far * RADIUS);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
