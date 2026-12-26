import {
  type AnimationAction,
  AnimationMixer,
  Color,
  LoopRepeat,
  MathUtils,
  type MeshStandardMaterial,
  type Object3D,
  Quaternion,
  Vector3,
} from 'three';
import { type BossFrame } from '@application/systems/boss/BossMover';
import { cloneModel, type ModelAsset } from '../assets/threeAssets';
import { type BossView } from '../levels/LevelView';
import { type StageContent } from '../scene/Stage';
import { type WorldTheme } from '../themes/WorldTheme';
import { golemPose, type GolemClip } from './golemPose';
import { ownGlow } from './ownGlow';

const CLIPS: readonly GolemClip[] = [
  'idle',
  'walk',
  'attack_slam',
  'attack_throw',
  'roar',
  'hit',
  'stunned',
  'death',
];
const FADE_SECONDS = 0.15;
const BURIED_DEPTH = 4.4;
/** Treme enquanto abre caminho pelo chão. */
const RISE_SHAKE = 0.05;
/**
 * Atordoado, ele se ajoelha. O clipe o deixa de pé, com o núcleo a 2,5 m: alto demais para o
 * machado, e o golpe certo pareceria erro de colisão.
 */
const KNEEL = { drop: 0.5, shin: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 1.5) };
const KNEEL_SPEED = 7;
const CHARGE_LEAN = 0.24;
/** Depois de cair, afunda e some. */
const CRUMBLE = { from: 1.9, seconds: 1.6, depth: 4 } as const;
const GLOW = { warning: 6, stunned: 9, flash: 14 } as const;
const PULSE_SPEED = 9;
const FLASH_SECONDS = 0.14;
const FLASH_COLOR = new Color('#ffffff');
/** Onde a pedra fica na mão, a partir do cotovelo. */
const HAND = new Vector3(0, -1.05, 0.1);

/** Desenha um chefe. O instante de cada golpe vem da simulação, como no rastejante. */
export class GolemView implements StageContent {
  private readonly model: Object3D;
  private readonly mixer: AnimationMixer;
  private readonly actions: ReadonlyMap<GolemClip, AnimationAction>;
  private readonly glow: MeshStandardMaterial;
  private readonly calmColor: Color;
  private readonly calmIntensity: number;
  private readonly warningColor: Color;
  private readonly legs: readonly Joint[];
  private kneel = 0;
  private lean = 0;
  private seconds = 0;
  private health: number;
  private sinceHit = Infinity;

  constructor(
    scene: Object3D,
    asset: ModelAsset,
    private readonly boss: BossView,
    warning: WorldTheme['warning'],
    private readonly stone: Object3D,
  ) {
    this.model = cloneModel(asset);
    this.glow = ownGlow(this.model);
    this.calmColor = this.glow.emissive.clone();
    this.calmIntensity = this.glow.emissiveIntensity;
    this.warningColor = new Color(warning.light);
    this.health = boss.brain.health;
    this.legs = ['leg_L', 'leg_R'].flatMap((name) => [
      { node: this.nodeOf(name), bent: new Quaternion(), clip: new Quaternion() },
      { node: this.nodeOf(name.replace('leg', 'shin')), bent: KNEEL.shin, clip: new Quaternion() },
    ]);
    for (const { node, clip } of this.legs) clip.copy(node.quaternion);
    stone.position.copy(HAND);
    this.nodeOf('forearm_R').add(stone);
    this.mixer = new AnimationMixer(this.model);
    this.actions = new Map(
      CLIPS.map((name) => {
        const clip = asset.animations.find((animation) => animation.name === name);
        if (!clip) throw new Error(`O chefe não tem a animação ${name}`);
        const action = this.mixer.clipAction(clip).setLoop(LoopRepeat, Infinity).play();
        action.setEffectiveWeight(name === 'idle' ? 1 : 0);
        return [name, action];
      }),
    );
    scene.add(this.model);
  }

  update(deltaSeconds: number, alpha: number): void {
    const frame = this.boss.frameAt(alpha);
    this.seconds += deltaSeconds;
    this.sinceHit += deltaSeconds;
    if (this.boss.brain.health < this.health) this.sinceHit = 0;
    this.health = this.boss.brain.health;

    const buried = frame.phase === 'defeated' ? frame.secondsInPhase - CRUMBLE.from : 0;
    const crumbled = MathUtils.clamp(buried / CRUMBLE.seconds, 0, 1);
    this.model.visible = frame.risen > 0 && crumbled < 1;
    if (!this.model.visible) return;
    this.animate(frame, deltaSeconds);
    this.place(frame, crumbled, deltaSeconds);
    this.light(frame, crumbled);
    this.stone.visible = frame.phase === 'warning' && frame.attack === 'throw';
    this.stone.scale.setScalar(Math.max(0.01, Math.min(1, frame.secondsInPhase / 0.4)));
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    this.model.removeFromParent();
    this.glow.dispose();
  }

  private nodeOf(name: string): Object3D {
    const node = this.model.getObjectByName(name);
    if (!node) throw new Error(`O chefe não tem a parte ${name}`);
    return node;
  }

  private animate(frame: BossFrame, deltaSeconds: number): void {
    const { clip, time, timeScale } = golemPose(frame, this.sinceHit);
    const step = deltaSeconds / FADE_SECONDS;
    for (const [name, action] of this.actions) {
      const weight = action.getEffectiveWeight() + (name === clip ? step : -step);
      action.setEffectiveWeight(MathUtils.clamp(weight, 0, 1));
      if (name !== clip) continue;
      action.setEffectiveTimeScale(timeScale);
      if (time !== null) action.time = Math.min(time, action.getClip().duration - 0.001);
    }
    // O mixer só escreve o que mudou: a dobra do quadro anterior precisa sair antes.
    for (const { node, clip: pose } of this.legs) node.quaternion.copy(pose);
    this.mixer.update(deltaSeconds);
    this.kneel = MathUtils.damp(
      this.kneel,
      frame.phase === 'stunned' ? 1 : 0,
      KNEEL_SPEED,
      deltaSeconds,
    );
    for (const { node, clip: pose, bent } of this.legs) {
      pose.copy(node.quaternion);
      node.quaternion.slerp(bent, this.kneel);
    }
  }

  private place(frame: BossFrame, crumbled: number, deltaSeconds: number): void {
    const { model } = this;
    model.position.copy(frame.position);
    model.position.y -=
      (1 - frame.risen) * BURIED_DEPTH + this.kneel * KNEEL.drop + crumbled * CRUMBLE.depth;
    if (frame.risen < 1 || crumbled > 0) {
      model.position.x += Math.sin(this.seconds * 47) * RISE_SHAKE;
      model.position.z += Math.cos(this.seconds * 53) * RISE_SHAKE;
    }
    const isCharging = frame.attack === 'charge' && frame.phase === 'attacking';
    this.lean = MathUtils.damp(this.lean, isCharging ? CHARGE_LEAN : 0, KNEEL_SPEED, deltaSeconds);
    model.rotation.set(this.lean, frame.facing, 0, 'YXZ');
  }

  /** Vermelho avisa; branco pulsando convida; apagado, acabou. */
  private light({ phase }: BossFrame, crumbled: number): void {
    const { glow } = this;
    const pulse = 0.75 + 0.25 * Math.sin(this.seconds * PULSE_SPEED);
    glow.emissive.copy(this.calmColor);
    glow.emissiveIntensity = this.calmIntensity;
    if (phase === 'warning' || phase === 'attacking') {
      glow.emissive.copy(this.warningColor);
      glow.emissiveIntensity = GLOW.warning;
    }
    if (phase === 'stunned') glow.emissiveIntensity = GLOW.stunned * pulse;
    if (phase === 'defeated') glow.emissiveIntensity *= 1 - crumbled;
    if (this.sinceHit < FLASH_SECONDS) {
      glow.emissive.copy(FLASH_COLOR);
      glow.emissiveIntensity = GLOW.flash;
    }
  }
}

interface Joint {
  readonly node: Object3D;
  /** De joelhos. */
  readonly bent: Quaternion;
  /** O que a animação pediu, antes de dobrar. */
  readonly clip: Quaternion;
}
