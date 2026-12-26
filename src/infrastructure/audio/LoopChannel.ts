import { Howl } from 'howler';

/** Um laço por vez, com transição. Serve à música e ao ambiente. */
export class LoopChannel {
  private readonly loops = new Map<string, Howl>();
  private current: string | null = null;
  private volume = 1;
  /** 1 é o volume escolhido; menos que isso, ao fundo. */
  private presence = 1;

  constructor(
    private readonly urlOf: (path: string) => string,
    /** Pasta dentro de assets/audio/. */
    private readonly folder: string,
    private readonly fadeMs: number,
  ) {}

  /** Os dois tocam juntos durante a troca: um some enquanto o outro chega. */
  play(name: string | null): void {
    if (name === this.current) return;
    const previous = this.current;
    this.current = name;
    if (name === null) {
      this.release(previous);
      return;
    }
    const next = this.loopOf(name);
    const swap = (): void => {
      // Pediram outro enquanto este baixava.
      if (this.current !== name) return;
      for (const other of this.loops.keys()) if (other !== name) this.release(other);
      // Voltou antes de a saída terminar: cancela o "parar" que estava marcado.
      next.off('fade');
      if (!next.playing()) next.play();
      next.fade(next.volume(), this.loudness, this.fadeMs);
    };
    // O anterior só sai quando o novo já pode tocar: baixar não vira silêncio.
    if (next.state() === 'loaded') swap();
    else {
      next.once('load', swap);
      next.load();
    }
  }

  setVolume(volume: number): void {
    this.volume = volume;
    this.settle(0);
  }

  setPresence(presence: number, fadeMs: number): void {
    if (presence === this.presence) return;
    this.presence = presence;
    this.settle(fadeMs);
  }

  private get loudness(): number {
    return this.volume * this.presence;
  }

  /** Leva o laço atual ao volume que vale agora. */
  private settle(fadeMs: number): void {
    const loop = this.current === null ? undefined : this.loops.get(this.current);
    if (!loop?.playing()) return;
    if (fadeMs === 0) loop.volume(this.loudness);
    else loop.fade(loop.volume(), this.loudness, fadeMs);
  }

  private release(name: string | null): void {
    const loop = name === null ? undefined : this.loops.get(name);
    if (!loop?.playing()) return;
    loop.off('fade');
    // Já em silêncio, não há saída suave nem o aviso de que ela terminou.
    if (loop.volume() === 0) {
      loop.stop();
      return;
    }
    loop.fade(loop.volume(), 0, this.fadeMs);
    // Só agora: ao interromper outra transição, o Howler avisa que ela "terminou", e isto pararia na hora.
    loop.once('fade', () => {
      loop.stop();
    });
  }

  private loopOf(name: string): Howl {
    const known = this.loops.get(name);
    if (known) return known;
    const howl = new Howl({
      // OGG primeiro: o MP3 põe um silêncio na emenda. E Web Audio, que emenda na amostra exata.
      src: ['ogg', 'mp3'].map((type) => this.urlOf(`audio/${this.folder}/${name}.${type}`)),
      html5: false,
      loop: true,
      volume: 0,
      preload: false,
      onloaderror: (_id, error) => {
        console.warn(`Laço ${this.folder}/${name} não carregou:`, error);
      },
    });
    this.loops.set(name, howl);
    return howl;
  }
}
