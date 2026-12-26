import { Howl, type HowlOptions } from 'howler';
import { type SoundTune } from '@application/ports/AudioPort';
import { WIND_SOUND } from '@application/systems/audio/CombatSounds';
import { type Vec3 } from '@domain/shared/Vec3';
import { hearAt, type Listener } from './hearAt';
import { VoiceLimiter } from './VoiceLimiter';

interface Clip {
  readonly path: string;
  readonly startMs: number;
  readonly durationMs: number;
  readonly fadeMs: number;
}

/** Trechos de arquivos maiores, com entrada e saída suaves. Só baixam na primeira vez que tocam. */
const CLIPS: Readonly<Record<string, Clip>> = {
  [WIND_SOUND]: { path: 'audio/ambience/desert', startMs: 3000, durationMs: 4500, fadeMs: 900 },
};
const CLIP = 'clip';

/** Sons curtos: tocam uma vez, de um ponto da fase ou sem lugar. */
export class EffectVoices {
  volume = 1;
  private readonly sounds: ReadonlyMap<string, Howl>;
  private readonly limiter = new VoiceLimiter({ minGapMs: 40, maxAtOnce: 4 });

  constructor(
    names: readonly string[],
    urlOf: (path: string) => string,
    private readonly listener: () => Listener | null,
  ) {
    this.sounds = new Map(
      [...new Set(names)].map((name) => [
        name,
        new Howl({
          ...sourceOf(name, urlOf),
          onend: () => {
            this.limiter.end(name);
          },
          onplayerror: () => {
            this.limiter.end(name);
          },
          onloaderror: (_id, error) => {
            console.warn(`Som ${name} não carregou:`, error);
          },
        }),
      ]),
    );
  }

  play(name: string, position?: Vec3, { volume = 1, pitch = 1 }: SoundTune = {}): void {
    const sound = this.sounds.get(name);
    if (!sound) throw new Error(`Som ${name} não foi registrado`);
    const listener = this.listener();
    const heard = position && listener ? hearAt(listener, position) : { volume: 1, pan: 0 };
    const loudness = heard.volume * volume * this.volume;
    if (loudness === 0) return;
    const clip = CLIPS[name];
    // Ainda baixando: tocaria atrasado, longe do que aconteceu na tela.
    if (sound.state() !== 'loaded' && !clip) return;
    if (!this.limiter.tryStart(name, performance.now())) return;
    if (sound.state() === 'unloaded') sound.load();
    const id = sound.play(clip ? CLIP : undefined);
    sound.stereo(heard.pan, id);
    sound.rate(pitch, id);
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

function sourceOf(name: string, urlOf: (path: string) => string): HowlOptions {
  const clip = CLIPS[name];
  if (!clip) return { src: [urlOf(`audio/sfx/${name}.mp3`)] };
  return {
    src: ['ogg', 'mp3'].map((extension) => urlOf(`${clip.path}.${extension}`)),
    sprite: { [CLIP]: [clip.startMs, clip.durationMs] },
    preload: false,
  };
}
