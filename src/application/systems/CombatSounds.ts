import { type CombatCue, type GameEventBus, type WorldCue } from '@application/events/GameEvent';
import { type AudioPort } from '@application/ports/AudioPort';

/** Não é um arquivo de efeito: é um trecho do ambiente do deserto, que é feito de vento. */
export const WIND_SOUND = 'wind_gust';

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
  boss_rise: 'boss_slam',
  boss_roar: 'boss_roar',
  boss_windup: 'boss_throw',
  boss_slam: 'boss_slam',
  boss_throw: 'boss_throw',
  // O pacote não tem um som de atordoar: o sino do checkpoint diz "agora!".
  boss_stunned: 'checkpoint',
  boss_hit: 'boss_hit',
  // Seco e agudo: o ouvido também percebe que não valeu.
  boss_blocked: 'ice_crack',
  boss_death: 'boss_death',
  stone_burst: 'land',
  stone_returned: 'hit_enemy',
  pillar_broken: 'boss_slam',
  pillar_rise: 'land',
};
/** O pacote não tem um som próprio para tudo: vento e areia reaproveitam os do deserto. */
const WORLD_SOUND_OF: Readonly<Record<WorldCue, string>> = {
  wind_warning: WIND_SOUND,
  icicle_crack: 'ice_crack',
  icicle_shatter: 'ice_crack',
  platform_shake: 'land',
  platform_fall: 'boss_slam',
  quicksand_step: 'step_desert_2',
  ice_step: 'step_ice_1',
  lava_burn: 'lava_burn',
  crawler_emerge: 'step_desert_3',
  floor_freeze: 'ice_crack',
  lava_rise: 'lava_burn',
  storm_start: WIND_SOUND,
  chest_open: 'chest',
  portal_open: 'portal',
};
const HEAL_SOUND = 'heart';

export const COMBAT_SOUNDS: readonly string[] = [
  ...new Set([...Object.values(SOUND_OF), ...Object.values(WORLD_SOUND_OF), HEAL_SOUND]),
];

/** O combate anuncia; aqui o anúncio vira som. */
export function connectCombatSounds(
  events: GameEventBus,
  audio: Pick<AudioPort, 'playEffect'>,
): void {
  events.on('CombatCue', ({ cue, position }) => {
    audio.playEffect(SOUND_OF[cue], position);
  });
  events.on('WorldCue', ({ cue, position }) => {
    audio.playEffect(WORLD_SOUND_OF[cue], position);
  });
  events.on('PlayerHealed', () => {
    audio.playEffect(HEAL_SOUND);
  });
}
