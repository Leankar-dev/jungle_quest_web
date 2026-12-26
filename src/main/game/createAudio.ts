import { type GameEventBus } from '@application/events/GameEvent';
import { COMBAT_SOUNDS, connectCombatSounds } from '@application/systems/audio/CombatSounds';
import { connectFootsteps, STEP_SOUNDS } from '@application/systems/audio/Footsteps';
import { connectGameSounds, GAME_SOUNDS } from '@application/systems/audio/GameSounds';
import { connectMusic } from '@application/systems/audio/Music';
import { HowlerAudio } from '@infrastructure/audio/HowlerAudio';
import { SystemRandom } from '@infrastructure/system/SystemRandom';
import { assetUrl } from '@main/config';
import { connectUiSounds, UI_SOUNDS } from '@presentation/navigation/UiSounds';
import { type LevelWorld } from './LevelWorld';

/** Liga os anúncios do jogo ao som. Ninguém que anuncia sabe que há som. */
export function createAudio(
  events: GameEventBus,
  world: Pick<LevelWorld, 'listener'>,
): HowlerAudio {
  const audio = new HowlerAudio({
    urlOf: assetUrl,
    listener: () => world.listener,
    effects: [...COMBAT_SOUNDS, ...GAME_SOUNDS, ...STEP_SOUNDS],
    interface: UI_SOUNDS,
  });
  connectMusic(events, audio);
  connectCombatSounds(events, audio);
  connectGameSounds(events, audio);
  connectFootsteps(events, audio, new SystemRandom());
  connectUiSounds(document.body, (name) => {
    audio.playInterface(name);
  });
  return audio;
}
