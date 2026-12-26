import {
  type AnimationAction,
  AnimationMixer,
  Color,
  LoopRepeat,
  type MeshStandardMaterial,
  type BufferGeometry,
  type Object3D,
  type SkinnedMesh,
  type Vector3,
} from 'three';
import { CRAWLER } from '@application/systems/combat/combatConfig';
import { type CrawlerFrame } from '@application/systems/combat/CrawlerActor';
import { cloneModel, type ModelAsset } from '../assets/threeAssets';
import { type StageContent } from '../scene/Stage';
import { type WorldTheme } from '../themes/WorldTheme';
import { crawlerPose, type CrawlerClip } from './crawlerPose';
import { rigParts } from './mergeRigidParts';
import { ownGlow } from './ownGlow';

const CLIPS: readonly CrawlerClip[] = ['idle', 'walk', 'attack', 'death'];
const FADE_SECONDS = 0.12;
const WARNING_INTENSITY = 7;
/** De onde sobe quem sai do chão. */
const BURIED_DEPTH = 0.9;
const HURT_COLOR = new Color('#ffffff');
const HURT_SECONDS = 0.12;
/** Mais longe que isto do jogador, sem sombra. */
const SHADOW_DISTANCE = 12;
/** O material das peças de pedra. */
export const CRAWLER_BODY = 'rock';
/** Do centro à pata mais distante, com folga para o bote. Em metros. */
const BODY_REACH = 1.8;

/** Desenha um rastejante. A simulação manda no instante do clipe: imagem e dano não se separam. */
export class CrawlerView implements StageContent {
  private readonly model: Object3D;
  private readonly mixer: AnimationMixer;
  private readonly actions: ReadonlyMap<CrawlerClip, AnimationAction>;
  private readonly glow: MeshStandardMaterial;
  private readonly calmColor: Color;
  private readonly warningColor: Color;
  private readonly calmIntensity: number;
  private readonly body: SkinnedMesh;

  constructor(
    scene: Object3D,
    asset: ModelAsset,
    /** As peças de pedra já fundidas, divididas por todos os rastejantes da fase. */
    body: BufferGeometry,
    private readonly frameAt: (alpha: number) => CrawlerFrame,
    /** O jogador. */
    private readonly focus: Vector3,
    warning: WorldTheme['warning'],
  ) {
    this.model = cloneModel(asset);
    this.warningColor = new Color(warning.light);
    this.glow = ownGlow(this.model);
    this.body = rigParts(this.model, CRAWLER_BODY, body, BODY_REACH);
    this.body.receiveShadow = true;
    // O miolo aceso e os enfeites ficam dentro da silhueta: a sombra deles não aparece.
    this.model.traverse((object) => {
      object.castShadow = false;
    });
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
    this.body.castShadow = this.model.position.distanceTo(this.focus) < SHADOW_DISTANCE;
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
    this.body.skeleton.dispose();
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
