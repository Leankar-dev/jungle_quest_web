import {
  type AnimationAction,
  AnimationMixer,
  Color,
  LoopRepeat,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
} from 'three';
import { CRAWLER } from '@application/systems/combat/combatConfig';
import { type CrawlerFrame } from '@application/systems/combat/CrawlerActor';
import { cloneModel, type ModelAsset } from '../assets/threeAssets';
import { type StageContent } from '../scene/Stage';
import { type WorldTheme } from '../themes/WorldTheme';
import { crawlerPose, type CrawlerClip } from './crawlerPose';

const CLIPS: readonly CrawlerClip[] = ['idle', 'walk', 'attack', 'death'];
const FADE_SECONDS = 0.12;
const WARNING_INTENSITY = 7;
/** De onde sobe quem sai do chão. */
const BURIED_DEPTH = 0.9;
const HURT_COLOR = new Color('#ffffff');
const HURT_SECONDS = 0.12;

/** Desenha um rastejante. A simulação manda no instante do clipe: imagem e dano não se separam. */
export class CrawlerView implements StageContent {
  private readonly model: Object3D;
  private readonly mixer: AnimationMixer;
  private readonly actions: ReadonlyMap<CrawlerClip, AnimationAction>;
  private readonly glow: MeshStandardMaterial;
  private readonly calmColor: Color;
  private readonly warningColor: Color;
  private readonly calmIntensity: number;

  constructor(
    scene: Object3D,
    asset: ModelAsset,
    private readonly frameAt: (alpha: number) => CrawlerFrame,
    warning: WorldTheme['warning'],
  ) {
    this.model = cloneModel(asset);
    this.warningColor = new Color(warning.light);
    this.glow = ownGlow(this.model);
    this.calmColor = this.glow.emissive.clone();
    this.calmIntensity = this.glow.emissiveIntensity;
    this.mixer = new AnimationMixer(this.model);
    this.actions = new Map(
      CLIPS.map((name) => {
        const clip = asset.animations.find((animation) => animation.name === name);
        if (!clip) throw new Error(`O rastejante não tem a animação ${name}`);
        const action = this.mixer.clipAction(clip).setLoop(LoopRepeat, Infinity).play();
        action.setEffectiveWeight(name === 'idle' ? 1 : 0);
        return [name, action];
      }),
    );
    scene.add(this.model);
  }

  update(deltaSeconds: number, alpha: number): void {
    const frame = this.frameAt(alpha);
    const isCorpse = frame.state === 'dead' && frame.secondsInState >= CRAWLER.corpseSeconds;
    this.model.visible = !isCorpse && frame.emerged > 0;
    if (!this.model.visible) return;
    this.model.position.copy(frame.position);
    this.model.position.y -= (1 - frame.emerged) * BURIED_DEPTH;
    this.model.rotation.y = frame.facing;
    this.light(frame);

    const { clip, time, timeScale } = crawlerPose(frame);
    const step = deltaSeconds / FADE_SECONDS;
    for (const [name, action] of this.actions) {
      const weight = action.getEffectiveWeight() + (name === clip ? step : -step);
      action.setEffectiveWeight(Math.min(1, Math.max(0, weight)));
      if (name !== clip) continue;
      action.setEffectiveTimeScale(timeScale);
      if (time !== null) action.time = Math.min(time, action.getClip().duration - 0.001);
    }
    this.mixer.update(deltaSeconds);
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    this.model.removeFromParent();
    this.glow.dispose();
  }

  private light({ state, secondsInState }: CrawlerFrame): void {
    const { glow } = this;
    const warning = state === 'windup' || state === 'lunge';
    const struck = (state === 'hurt' || state === 'dead') && secondsInState < HURT_SECONDS;
    glow.emissive.copy(struck ? HURT_COLOR : warning ? this.warningColor : this.calmColor);
    glow.emissiveIntensity = warning || struck ? WARNING_INTENSITY : this.calmIntensity;
    // Morto, a luz se apaga.
    if (state === 'dead' && !struck) {
      glow.emissiveIntensity *= Math.max(0, 1 - secondsInState / CRAWLER.corpseSeconds);
    }
  }
}

/** Uma cópia por rastejante: só acende quem vai atacar. Também liga as sombras. */
function ownGlow(model: Object3D): MeshStandardMaterial {
  const meshes: Mesh[] = [];
  model.traverse((object) => {
    if (object instanceof Mesh) meshes.push(object as Mesh);
  });
  let own: MeshStandardMaterial | null = null;
  for (const mesh of meshes) {
    mesh.castShadow = mesh.receiveShadow = true;
    const { material } = mesh;
    if (!(material instanceof MeshStandardMaterial) || material.name !== 'glow') continue;
    own ??= material.clone();
    mesh.material = own;
  }
  if (!own) throw new Error('O rastejante não tem o material glow');
  return own;
}
