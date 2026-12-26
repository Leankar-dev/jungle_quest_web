import { type CombatCue, type GameEventBus } from '@application/events/GameEvent';
import { type AudioPort } from '@application/ports/AudioPort';

/** Arquivo de assets/audio/sfx/ para cada momento. Não há som próprio de rastejante no pacote. */
const SOUND_OF: Readonly<Record<CombatCue, string>> = {
  swing: 'attack',
  enemy_hit: 'hit_enemy',
  enemy_defeated: 'boss_hit',
  player_hit: 'hurt',
  crawler_warning: 'boss_throw',
  launcher_warning: 'lava_burn',
  projectile_burst: 'land',
  barrel_broken: 'ice_crack',
};
const HEAL_SOUND = 'heart';

export const COMBAT_SOUNDS: readonly string[] = [
  ...new Set([...Object.values(SOUND_OF), HEAL_SOUND]),
];

/** O combate anuncia; aqui o anúncio vira som. */
export function connectCombatSounds(
  events: GameEventBus,
  audio: Pick<AudioPort, 'playEffect'>,
): void {
  events.on('CombatCue', ({ cue, position }) => {
    audio.playEffect(SOUND_OF[cue], position);
  });
  events.on('PlayerHealed', () => {
    audio.playEffect(HEAL_SOUND);
  });
}
