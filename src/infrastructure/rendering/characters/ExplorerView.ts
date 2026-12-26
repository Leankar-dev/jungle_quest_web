import {
  AnimationMixer,
  Group,
  Mesh,
  type Object3D,
  type PerspectiveCamera,
  SkinnedMesh,
  Vector3,
} from 'three';
import { type PlayerFrame } from '@application/systems/player/PlayerController';
import { type AssetRequest } from '../assets/AssetLoader';
import { cloneModel, modelOf, type ThreeBundle } from '../assets/threeAssets';
import { type StageContent } from '../scene/Stage';
import { type Side } from './stepStrikes';
import { AnimationLayerPlayer } from './AnimationLayerPlayer';

const EXPLORER = 'models/characters/explorer.glb';
const AXE = 'models/common/wooden_axe_03.glb';
export const EXPLORER_ASSETS: readonly AssetRequest[] = [
  { path: EXPLORER, type: 'model' },
  { path: AXE, type: 'model' },
];

/** As coxas saem do osso abaixo deste, então daqui para cima é só tronco. */
const TORSO_ROOT = 'Bip01_Spine1';
const FEET = { left: 'Bip01_L_Foot', right: 'Bip01_R_Foot' } as const;
const HAND = 'Bip01_R_Hand';
/** O esqueleto está em centímetros, sob um nó de escala 0,01. */
const BONE_SCALE = 100;
/** Encaixe do cabo na palma, ajustado olhando. Centímetros e radianos, no espaço do osso. */
const AXE_GRIP = { position: [9, 3, 0], rotation: [Math.PI / 2, Math.PI / 2, 0] } as const;
/** Mais perto que isto, o corpo taparia a tela. */
const HIDE_DISTANCE = 0.9;
const HEAD_HEIGHT = 1.5;
/** Invencível, some e volta neste ritmo. Fica mais tempo visível que escondido. */
const BLINK_SECONDS = 0.16;
const BLINK_HIDDEN = 0.35;

/** Abaixo disto, o corpo só se ajeita: não é um passo. */
const MIN_STEP_SPEED = 0.6;

export interface StepContact {
  readonly side: Side;
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly facing: number;
  readonly speed: number;
}

export interface ExplorerStatus {
  readonly isFrozen: boolean;
  readonly isInvincible: boolean;
}

/** Desenha o explorador. Só lê o `PlayerFrame`; nunca decide movimento. */
export class ExplorerView implements StageContent {
  private readonly model: Object3D;
  private readonly mixer: AnimationMixer;
  private readonly legs: AnimationLayerPlayer;
  private readonly torso: AnimationLayerPlayer;
  private readonly feet: Readonly<Record<Side, Object3D>>;
  private readonly foot = new Vector3();
  private blinkSeconds = 0;

  constructor(
    scene: Object3D,
    bundle: ThreeBundle,
    private readonly camera: PerspectiveCamera,
    /** Ponto que a sombra do sol acompanha. */
    private readonly focus: Vector3,
    private readonly frameAt: (alpha: number) => PlayerFrame,
    private readonly status: ExplorerStatus = { isFrozen: false, isInvincible: false },
    private readonly onStep: (step: StepContact) => void = () => undefined,
  ) {
    const asset = modelOf(bundle, EXPLORER);
    this.model = cloneModel(asset);
    boneOf(this.model, HAND).add(createAxe(bundle));
    this.model.traverse((object) => {
      object.castShadow = object.receiveShadow = true;
      // A caixa de recorte é a da pose parada: caído, sumiria com parte do corpo ainda na tela.
      if (object instanceof SkinnedMesh) object.frustumCulled = false;
    });

    this.feet = { left: boneOf(this.model, FEET.left), right: boneOf(this.model, FEET.right) };

    const torsoBones = new Set<string>();
    boneOf(this.model, TORSO_ROOT).traverse((bone) => torsoBones.add(bone.name));
    this.mixer = new AnimationMixer(this.model);
    this.legs = new AnimationLayerPlayer(
      this.mixer,
      asset.animations,
      (bone) => !torsoBones.has(bone),
    );
    this.torso = new AnimationLayerPlayer(this.mixer, asset.animations, (bone) =>
      torsoBones.has(bone),
    );
    scene.add(this.model);
  }

  update(realSeconds: number, alpha: number): void {
    const deltaSeconds = this.status.isFrozen ? 0 : realSeconds;
    this.blinkSeconds = this.status.isInvincible ? this.blinkSeconds + realSeconds : 0;
    const blinkedOut = (this.blinkSeconds / BLINK_SECONDS) % 1 > 1 - BLINK_HIDDEN;
    const { position, facing, speed, pose, camera } = this.frameAt(alpha);
    this.model.position.copy(position);
    this.model.rotation.y = facing;
    this.focus.copy(position);
    this.camera.position.copy(camera.position);
    this.camera.lookAt(camera.target.x, camera.target.y, camera.target.z);

    this.legs.update(deltaSeconds, pose.legs, speed);
    this.torso.update(deltaSeconds, pose.torso, speed, this.legs);
    this.mixer.update(deltaSeconds);
    for (const side of this.legs.takeStrikes()) {
      if (speed < MIN_STEP_SPEED) continue;
      const { x, z } = this.feet[side].getWorldPosition(this.foot);
      this.onStep({ side, position: { x, y: position.y, z }, facing, speed });
    }

    const { x, y, z } = camera.position;
    this.model.visible =
      !blinkedOut &&
      Math.hypot(x - position.x, y - position.y - HEAD_HEIGHT, z - position.z) > HIDE_DISTANCE;
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    this.model.removeFromParent();
    // O clone tem esqueleto próprio, com uma textura de ossos; malha e materiais são do modelo.
    this.model.traverse((object) => {
      if (object instanceof SkinnedMesh) object.skeleton.dispose();
    });
  }
}

function createAxe(bundle: ThreeBundle): Object3D {
  const axe = new Group();
  axe.add(cloneModel(modelOf(bundle, AXE)));
  axe.scale.setScalar(BONE_SCALE);
  axe.position.set(...AXE_GRIP.position);
  axe.rotation.set(...AXE_GRIP.rotation);
  return axe;
}

function boneOf(model: Object3D, name: string): Object3D {
  const bone = model.getObjectByName(name);
  if (!bone || bone instanceof Mesh) throw new Error(`Osso ${name} não existe no explorador`);
  return bone;
}
