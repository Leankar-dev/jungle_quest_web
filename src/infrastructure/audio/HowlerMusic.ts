import { Howl } from 'howler';
import { type AudioChannel, type AudioPort, type MusicTrack } from '@application/ports/AudioPort';

const FADE_MS = 700;

/** Uma música por vez, em repetição, com troca suave. Cada arquivo só baixa quando toca. */
export class HowlerMusic implements Pick<AudioPort, 'playMusic' | 'setVolume'> {
  private readonly tracks = new Map<MusicTrack, Howl>();
  private playing: MusicTrack | null = null;
  private volume = 1;

  constructor(private readonly urlOf: (path: string) => string) {}

  playMusic(track: MusicTrack | null): void {
    if (track === this.playing) return;
    const previous = this.playing === null ? undefined : this.tracks.get(this.playing);
    if (previous) {
      previous.off('fade');
      // Já em silêncio, não há saída suave nem o aviso de que ela terminou.
      if (previous.volume() === 0) previous.stop();
      else {
        previous.once('fade', () => previous.stop());
        previous.fade(previous.volume(), 0, FADE_MS);
      }
    }
    this.playing = track;
    if (track === null) return;
    const next = this.trackOf(track);
    // Voltou antes de a saída terminar: cancela o "parar" que estava marcado.
    next.off('fade');
    if (!next.playing()) next.play();
    next.fade(0, this.volume, FADE_MS);
  }

  setVolume(channel: AudioChannel, volume: number): void {
    if (channel !== 'music') return;
    this.volume = volume;
    if (this.playing !== null) this.trackOf(this.playing).volume(volume);
  }

  /** Com a aba escondida, a partida pausa; a música também se cala. */
  setMuted(muted: boolean): void {
    for (const track of this.tracks.values()) track.mute(muted);
  }

  private trackOf(track: MusicTrack): Howl {
    const known = this.tracks.get(track);
    if (known) return known;
    const howl = new Howl({
      src: ['ogg', 'mp3'].map((extension) => this.urlOf(`audio/music/${track}.${extension}`)),
      loop: true,
      volume: 0,
      onloaderror: (_id, error) => {
        console.warn(`Música ${track} não carregou:`, error);
      },
    });
    this.tracks.set(track, howl);
    return howl;
  }
}
