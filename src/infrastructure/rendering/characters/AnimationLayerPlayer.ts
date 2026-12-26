import {
  type AnimationAction,
  AnimationClip,
  type AnimationMixer,
  LoopOnce,
  LoopRepeat,
} from 'three';
import {
  type AnimationLayer,
  type AnimationState,
} from '@application/systems/player/PlayerAnimation';
import { type Side, strikesBetween } from './stepStrikes';
import { type ClipSettings, EXPLORER_CLIPS, timeScaleFor } from './explorerClips';

/** Toca as animações de uma parte do corpo, misturando a que entra com as que saem. */
export class AnimationLayerPlayer {
  private readonly actions: ReadonlyMap<AnimationState, AnimationAction>;
  private current: AnimationState | null = null;
  private entry = -1;
  private lastPhase = 0;

  constructor(
    mixer: AnimationMixer,
    clips: readonly AnimationClip[],
    /** Quais ossos esta camada move. */
    ownsBone: (name: string) => boolean,
  ) {
    const states = Object.entries(EXPLORER_CLIPS) as [AnimationState, ClipSettings][];
    this.actions = new Map(
      states.map(([state, settings]) => {
        const clip = clips.find(({ name }) => name === settings.clip);
        if (!clip) throw new Error(`O modelo não tem a animação ${settings.clip}`);
        const tracks = clip.tracks.filter((track) => ownsBone(track.name.split('.')[0] ?? ''));
        const action = mixer.clipAction(new AnimationClip(clip.name, clip.duration, tracks));
        action.setLoop(settings.loop ? LoopRepeat : LoopOnce, Infinity);
        // Fica no último quadro: caído continua caído.
        action.clampWhenFinished = true;
        return [state, action];
      }),
    );
  }

  /** `lead` é a camada das pernas: o tronco entra no mesmo ponto do passo. */
  update(deltaSeconds: number, layer: AnimationLayer, speed: number, lead?: AnimationLayerPlayer) {
    if (layer.entry !== this.entry) this.enter(layer, lead);
    const { fade } = EXPLORER_CLIPS[layer.state];
    const active = this.actionOf(layer.state);
    active.setEffectiveTimeScale(timeScaleFor(EXPLORER_CLIPS[layer.state], speed));

    // Os pesos somam sempre 1, mesmo se a troca for interrompida no meio por outra.
    const before = active.getEffectiveWeight();
    const weight = Math.min(1, before + deltaSeconds / fade);
    const shrink = before < 1 ? (1 - weight) / (1 - before) : 0;
    for (const action of this.actions.values()) {
      if (action === active || !action.isScheduled()) continue;
      const left = action.getEffectiveWeight() * shrink;
      if (left > 0) action.setEffectiveWeight(left);
      else action.stop();
    }
    active.setEffectiveWeight(weight);
  }

  /** Os pés que tocaram o chão desde a última pergunta. Chame depois de o mixer andar. */
  takeStrikes(): readonly Side[] {
    const strikes = this.current === null ? undefined : EXPLORER_CLIPS[this.current].strikes;
    if (!strikes) return [];
    const before = this.lastPhase;
    this.lastPhase = this.stepPhase();
    return strikesBetween(strikes, before, this.lastPhase);
  }

  private enter({ state, entry }: AnimationLayer, lead?: AnimationLayerPlayer): void {
    const next = this.actionOf(state);
    const { loop, startAt = 0, naturalSpeed } = EXPLORER_CLIPS[state];
    const fading = next.isScheduled();
    const weight = this.current === null ? 1 : fading ? next.getEffectiveWeight() : 0;
    // Um ciclo que ainda está sumindo continua de onde está; uma ação recomeça.
    if (!fading || !loop) {
      next.reset();
      next.time = startAt;
    }
    const guide = lead?.current === state ? lead : this;
    if (naturalSpeed !== undefined) next.time = guide.stepPhase() * next.getClip().duration;
    next.setEffectiveWeight(weight).play();
    this.lastPhase = next.time / next.getClip().duration;
    this.current = state;
    this.entry = entry;
  }

  /** Em que ponto do passo está, de 0 a 1: andar e correr trocam sem cruzar as pernas. */
  private stepPhase(): number {
    if (this.current === null || EXPLORER_CLIPS[this.current].naturalSpeed === undefined) return 0;
    const action = this.actionOf(this.current);
    return action.time / action.getClip().duration;
  }

  private actionOf(state: AnimationState): AnimationAction {
    const action = this.actions.get(state);
    if (!action) throw new Error(`Sem animação para ${state}`);
    return action;
  }
}
