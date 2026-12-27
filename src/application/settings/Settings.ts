import { type AudioChannel } from '@application/ports/AudioPort';
import { type Assistance, NO_ASSISTANCE } from '@domain/level/Assistance';
import { DEFAULT_KEYS, type KeyBindings } from './KeyBindings';

export const QUALITY_OPTIONS = ['auto', 'low', 'medium', 'high'] as const;
export type QualityOption = (typeof QUALITY_OPTIONS)[number];

export const TEXT_SCALES = [1, 1.15, 1.3, 1.5] as const;
export type TextScale = (typeof TEXT_SCALES)[number];

export const VOLUME_CHANNELS = ['music', 'effects', 'ambience', 'interface'] as const;
export type VolumeChannel = Extract<AudioChannel, (typeof VOLUME_CHANNELS)[number]>;

export const SENSITIVITY = { min: 0.3, max: 2.5, step: 0.1 } as const;

export interface Settings {
  /** `auto` escolhe pela placa de vídeo. */
  readonly quality: QualityOption;
  /** De 0 a 1. */
  readonly volumes: Readonly<Record<VolumeChannel, number>>;
  readonly sensitivity: number;
  readonly invertY: boolean;
  /** A câmera vira aos poucos para onde o explorador anda. */
  readonly cameraFollowsTurns: boolean;
  readonly cameraShake: boolean;
  /** Nulo segue o sistema operacional até a pessoa escolher aqui. */
  readonly reducedMotion: boolean | null;
  readonly textScale: TextScale;
  /** Só em aparelhos que vibram. */
  readonly vibration: boolean;
  readonly assistance: Assistance;
  readonly keys: KeyBindings;
}

export const DEFAULT_SETTINGS: Settings = {
  quality: 'auto',
  volumes: { music: 0.7, effects: 0.9, ambience: 0.7, interface: 0.6 },
  sensitivity: 1,
  invertY: false,
  cameraFollowsTurns: true,
  cameraShake: true,
  reducedMotion: null,
  textScale: 1,
  vibration: true,
  assistance: NO_ASSISTANCE,
  keys: DEFAULT_KEYS,
};
