import { Howler } from 'howler';
import {
  type AudioChannel,
  type AudioPort,
  type MusicTrack,
  type SoundTune,
} from '@application/ports/AudioPort';
import { type WorldId } from '@domain/shared/ids';
import { type Vec3 } from '@domain/shared/Vec3';
import { EffectVoices } from './EffectVoices';
import { EmitterLoops } from './EmitterLoops';
import { type Listener } from './hearAt';
import { LoopChannel } from './LoopChannel';

const SWAP_MS = 1500;
/** Nos momentos importantes a música perde 40%. */
const DUCKED = 0.6;
const DUCK_MS = 300;

export interface HowlerAudioOptions {
  readonly urlOf: (path: string) => string;
  /** De onde se ouve: a câmera. Nulo sem fase aberta. */
  readonly listener: () => Listener | null;
  readonly effects: readonly string[];
  readonly interface: readonly string[];
}

/**
 * Todo o som do jogo. O navegador só libera áudio depois do primeiro clique ou tecla; o Howler
 * guarda o que foi pedido antes e começa sozinho nesse momento.
 */
export class HowlerAudio implements AudioPort {
  private readonly music: LoopChannel;
  private readonly ambience: LoopChannel;
  private readonly effects: EffectVoices;
  private readonly interface: EffectVoices;
  private readonly emitters: EmitterLoops;
  private duckTimer: ReturnType<typeof setTimeout> | undefined;

  constructor({ urlOf, listener, effects, interface: clicks }: HowlerAudioOptions) {
    this.music = new LoopChannel(urlOf, 'music', SWAP_MS);
    this.ambience = new LoopChannel(urlOf, 'ambience', SWAP_MS);
    this.effects = new EffectVoices(effects, urlOf, listener);
    this.interface = new EffectVoices(clicks, urlOf, () => null);
    this.emitters = new EmitterLoops(urlOf, listener);
  }

  playMusic(track: MusicTrack | null): void {
    this.music.play(track);
  }

  playAmbience(world: WorldId | null): void {
    this.ambience.play(world);
  }

  playEffect(name: string, position?: Vec3, tune?: SoundTune): void {
    this.effects.play(name, position, tune);
  }

  playInterface(name: string): void {
    this.interface.play(name);
  }

  setEmitter(name: string, position: Vec3 | null): void {
    this.emitters.set(name, position);
  }

  duckMusic(seconds: number): void {
    clearTimeout(this.duckTimer);
    this.music.setPresence(seconds > 0 ? DUCKED : 1, DUCK_MS);
    if (seconds <= 0 || seconds === Infinity) return;
    this.duckTimer = setTimeout(() => {
      this.music.setPresence(1, DUCK_MS);
    }, seconds * 1000);
  }

  setVolume(channel: AudioChannel, volume: number): void {
    switch (channel) {
      case 'music':
        this.music.setVolume(volume);
        break;
      case 'ambience':
        this.ambience.setVolume(volume);
        break;
      case 'effects':
        this.effects.volume = this.emitters.volume = volume;
        break;
      case 'interface':
        this.interface.volume = volume;
        break;
    }
  }

  /** Com a aba escondida, o jogo inteiro se cala. */
  setMuted(muted: boolean): void {
    Howler.mute(muted);
  }
}
