import { Howler } from 'howler';
import { type Vec3 } from '@domain/shared/Vec3';
import { hearAt, type Listener } from './hearAt';
import { seamlessLoop } from './seamlessLoop';

interface EmitterSettings {
  readonly volume: number;
  /** Bem devagar, um estouro curto vira um ronco contínuo. */
  readonly rate: number;
}
const SETTINGS: Readonly<Record<string, EmitterSettings>> = {
  portal: { volume: 0.32, rate: 0.5 },
  lava_burn: { volume: 0.4, rate: 0.35 },
};
/** Segundos para o volume alcançar o valor novo: a câmera gira sem o som pular. */
const SMOOTHING = 0.12;

interface Loop {
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
  readonly pan: StereoPannerNode;
}

/**
 * Sons contínuos presos a um ponto. O Howler não emenda um MP3 sem silêncio, então aqui o laço é
 * montado a partir das amostras. A saída passa pelo Howler: silenciar tudo vale também para eles.
 */
export class EmitterLoops {
  volume = 1;
  private readonly loops = new Map<string, Loop>();
  private readonly buffers = new Map<string, AudioBuffer | 'loading'>();

  constructor(
    private readonly urlOf: (path: string) => string,
    private readonly listener: () => Listener | null,
  ) {}

  set(name: string, position: Vec3 | null): void {
    const listener = this.listener();
    const heard = position && listener ? hearAt(listener, position) : { volume: 0, pan: 0 };
    const loudness = heard.volume * this.volume * (SETTINGS[name]?.volume ?? 1);
    const loop = this.loops.get(name) ?? (loudness > 0 ? this.start(name) : null);
    if (!loop) return;
    const now = loop.gain.context.currentTime;
    loop.gain.gain.setTargetAtTime(loudness, now, SMOOTHING);
    loop.pan.pan.setTargetAtTime(heard.pan, now, SMOOTHING);
  }

  /** Nulo enquanto o arquivo não chegou. */
  private start(name: string): Loop | null {
    const buffer = this.buffers.get(name);
    if (!buffer) void this.load(name);
    if (!buffer || buffer === 'loading') return null;
    const { ctx, masterGain } = Howler;
    const source = new AudioBufferSourceNode(ctx, {
      buffer,
      loop: true,
      playbackRate: SETTINGS[name]?.rate ?? 1,
    });
    const gain = new GainNode(ctx, { gain: 0 });
    const pan = new StereoPannerNode(ctx);
    source.connect(gain).connect(pan).connect(masterGain);
    source.start();
    const loop = { source, gain, pan };
    this.loops.set(name, loop);
    return loop;
  }

  private async load(name: string): Promise<void> {
    this.buffers.set(name, 'loading');
    try {
      const response = await fetch(this.urlOf(`audio/sfx/${name}.mp3`));
      if (!response.ok) throw new Error(`HTTP ${String(response.status)}`);
      const { ctx } = Howler;
      const sound = await ctx.decodeAudioData(await response.arrayBuffer());
      const overlap = Math.floor(sound.length / 2);
      const channels = Array.from({ length: sound.numberOfChannels }, (_, i) =>
        seamlessLoop(sound.getChannelData(i), overlap),
      );
      const loop = ctx.createBuffer(channels.length, sound.length - overlap, sound.sampleRate);
      channels.forEach((samples, i) => {
        loop.copyToChannel(samples, i);
      });
      this.buffers.set(name, loop);
    } catch (error) {
      // Continua "carregando": sem este som o jogo segue, e insistir a cada passo não ajudaria.
      console.warn(`Som contínuo ${name} não carregou:`, error);
    }
  }
}
