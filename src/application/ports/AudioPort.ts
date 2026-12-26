import { type WorldId } from '@domain/shared/ids';
import { type Vec3 } from '@domain/shared/Vec3';

export type AudioChannel = 'music' | 'effects' | 'ambience' | 'interface';
export type MusicTrack = WorldId | 'menu' | 'boss';

export interface AudioPort {
  /** `null` silencia. */
  playMusic(track: MusicTrack | null): void;
  playAmbience(world: WorldId | null): void;
  /** `name` é o arquivo em assets/audio/sfx/. Com posição, o som vem daquele ponto. */
  playEffect(name: string, position?: Vec3): void;
  /** De 0 a 1. */
  setVolume(channel: AudioChannel, volume: number): void;
}
