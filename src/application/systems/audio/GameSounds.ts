import { type GameEvent, type GameEventBus } from '@application/events/GameEvent';
import { type AudioPort } from '@application/ports/AudioPort';

type Sound = Readonly<{ event: GameEvent['type']; name: string }>;

/** Conquistas da fase, sem lugar no espaço: são para quem joga, e não do cenário. */
const SOUNDS: readonly Sound[] = [
  { event: 'FragmentCollected', name: 'star' },
  { event: 'KeyCollected', name: 'key' },
  { event: 'PlayerHealed', name: 'heart' },
  { event: 'LifeGained', name: 'heart' },
  { event: 'CheckpointActivated', name: 'checkpoint' },
  { event: 'PortalOpened', name: 'portal' },
  { event: 'LevelCompleted', name: 'level_complete' },
  { event: 'LevelFailed', name: 'game_over' },
  { event: 'AchievementUnlocked', name: 'achievement' },
];
const MOVE_SOUNDS = { jump: 'jump', land: 'land' } as const;
/** O pulo se repete a fase inteira: baixo, ele acompanha; alto, cansa. */
const MOVE_VOLUME = 0.55;

export const GAME_SOUNDS: readonly string[] = [
  ...new Set([...SOUNDS.map(({ name }) => name), ...Object.values(MOVE_SOUNDS)]),
];

export function connectGameSounds(
  events: GameEventBus,
  audio: Pick<AudioPort, 'playEffect'>,
): void {
  for (const { event, name } of SOUNDS) {
    events.on(event, () => {
      audio.playEffect(name);
    });
  }
  events.on('MoveCue', ({ cue, position }) => {
    audio.playEffect(MOVE_SOUNDS[cue], position, { volume: MOVE_VOLUME });
  });
}
