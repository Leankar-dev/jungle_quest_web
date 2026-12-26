import { type WorldId } from '@domain/shared/ids';
import { type Vec3 } from '@domain/shared/Vec3';

export type AudioChannel = 'music' | 'effects' | 'ambience' | 'interface';
export type MusicTrack = WorldId | 'menu' | 'boss';

/** 1 é o som original. */
export interface SoundTune {
  readonly volume?: number;
  /** Mais alto que 1 soa mais agudo e mais rápido. */
  readonly pitch?: number;
}

/** Nomes de efeitos são arquivos de assets/audio/sfx/. */
export interface AudioPort {
  /** Troca com transição suave. `null` silencia. */
  playMusic(track: MusicTrack | null): void;
  playAmbience(world: WorldId | null): void;
  /** Com posição, o som vem daquele ponto. */
  playEffect(name: string, position?: Vec3, tune?: SoundTune): void;
  playInterface(name: string): void;
  /** Som contínuo que sai de um ponto, como o portal. Mude o ponto à vontade; `null` cala. */
  setEmitter(name: string, position: Vec3 | null): void;
  /** Abaixa a música por estes segundos. `Infinity` espera o próximo pedido; zero a devolve. */
  duckMusic(seconds: number): void;
  /** De 0 a 1. */
  setVolume(channel: AudioChannel, volume: number): void;
}
