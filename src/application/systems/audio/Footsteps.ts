import { type Footing, type GameEventBus } from '@application/events/GameEvent';
import { type AudioPort } from '@application/ports/AudioPort';
import { type RandomSource } from '@application/ports/RandomSource';

/** O pacote grava um chão por mundo. Pedra e gelo liso usam o do vulcão, que é o mais duro. */
const SET_OF: Readonly<Record<Footing, string>> = {
  soil: 'step_forest',
  sand: 'step_desert',
  snow: 'step_ice',
  stone: 'step_volcano',
  ice: 'step_volcano',
};
/** Gelo liso soa mais agudo que pedra. */
const BASE_PITCH: Readonly<Record<Footing, number>> = {
  soil: 1,
  sand: 1,
  snow: 1,
  stone: 1,
  ice: 1.25,
};
const VARIATIONS = 3;
const PITCH_SPREAD = 0.06;
/** Correndo, pisa-se mais forte. */
const SOFT = { speed: 1.4, volume: 0.35 };
const HARD = { speed: 7, volume: 0.75 };

export const STEP_SOUNDS: readonly string[] = [...new Set(Object.values(SET_OF))].flatMap((set) =>
  Array.from({ length: VARIATIONS }, (_, i) => `${set}_${String(i + 1)}`),
);

/** O ouvido percebe repetição exata em segundos: nunca a mesma amostra duas vezes seguidas. */
export function connectFootsteps(
  events: GameEventBus,
  audio: Pick<AudioPort, 'playEffect'>,
  random: RandomSource,
): void {
  let last = 0;
  events.on('FootStep', ({ footing, position, speed }) => {
    // Sorteia um salto de 1 ou 2 entre as três, e não a amostra: assim nunca cai na anterior.
    last = (last + 1 + Math.floor(random.next() * (VARIATIONS - 1))) % VARIATIONS;
    const effort = Math.min(1, Math.max(0, (speed - SOFT.speed) / (HARD.speed - SOFT.speed)));
    audio.playEffect(`${SET_OF[footing]}_${String(last + 1)}`, position, {
      volume: SOFT.volume + (HARD.volume - SOFT.volume) * effort,
      pitch: BASE_PITCH[footing] * (1 + (random.next() * 2 - 1) * PITCH_SPREAD),
    });
  });
}
