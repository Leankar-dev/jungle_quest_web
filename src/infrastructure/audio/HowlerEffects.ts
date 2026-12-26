import { Howl, type HowlOptions } from 'howler';
import { type AudioChannel, type AudioPort } from '@application/ports/AudioPort';
import { WIND_SOUND } from '@application/systems/CombatSounds';
import { type Vec3 } from '@domain/shared/Vec3';
import { hearAt, type Listener } from './hearAt';

/** Dois golpes no mesmo quadro somariam o volume e estourariam o som. */
const MIN_REPEAT_MS = 40;

/** Trechos de arquivos maiores, com entrada e saída suaves. Só baixam na primeira vez que tocam. */
const CLIPS: Readonly<Record<string, Clip>> = {
  [WIND_SOUND]: { path: 'audio/ambience/desert', startMs: 3000, durationMs: 4500, fadeMs: 900 },
};

interface Clip {
  readonly path: string;
  readonly startMs: number;
  readonly durationMs: number;
  readonly fadeMs: number;
}

/**
 * Só os efeitos do combate. Música, ambiente, canais de volume e passos são da fase 11, que
 * completa a `AudioPort`.
 */
export class HowlerEffects implements Pick<AudioPort, 'playEffect' | 'setVolume'> {
  private readonly sounds: ReadonlyMap<string, Howl>;
  private master = 1;
  private readonly lastPlayedMs = new Map<string, number>();

  constructor(
    names: readonly string[],
    urlOf: (path: string) => string,
    private readonly listener: () => Listener | null,
  ) {
    this.sounds = new Map(
      names.map((name) => [
        name,
        new Howl({
          ...sourceOf(name, urlOf),
          onloaderror: (_id, error) => {
            console.warn(`Som ${name} não carregou:`, error);
          },
        }),
      ]),
    );
  }

  /** Só há efeitos por enquanto: os outros canais entram na fase 11. */
  setVolume(channel: AudioChannel, volume: number): void {
    if (channel === 'effects') this.master = volume;
  }

  playEffect(name: string, position?: Vec3): void {
    const sound = this.sounds.get(name);
    if (!sound) throw new Error(`Som ${name} não foi registrado`);
    const now = performance.now();
    if (now - (this.lastPlayedMs.get(name) ?? -Infinity) < MIN_REPEAT_MS) return;
    const listener = this.listener();
    const { volume, pan } =
      position && listener ? hearAt(listener, position) : { volume: 1, pan: 0 };
    if (volume * this.master === 0) return;
    this.lastPlayedMs.set(name, now);
    const clip = CLIPS[name];
    // O Howler guarda o pedido e toca assim que o arquivo chega.
    if (sound.state() === 'unloaded') sound.load();
    const id = sound.play(clip ? CLIP : undefined);
    const loudness = volume * this.master;
    sound.stereo(pan, id);
    if (!clip) {
      sound.volume(loudness, id);
      return;
    }
    const { durationMs, fadeMs } = clip;
    sound.fade(0, loudness, fadeMs, id);
    setTimeout(() => {
      sound.fade(loudness, 0, fadeMs, id);
    }, durationMs - fadeMs);
  }
}

const CLIP = 'clip';

function sourceOf(name: string, urlOf: (path: string) => string): HowlOptions {
  const clip = CLIPS[name];
  if (!clip) return { src: [urlOf(`audio/sfx/${name}.mp3`)] };
  return {
    src: ['ogg', 'mp3'].map((extension) => urlOf(`${clip.path}.${extension}`)),
    sprite: { [CLIP]: [clip.startMs, clip.durationMs] },
    preload: false,
  };
}
