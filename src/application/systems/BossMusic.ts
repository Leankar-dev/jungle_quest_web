import { type GameEventBus } from '@application/events/GameEvent';
import { type AudioPort } from '@application/ports/AudioPort';

/** A música do chefe entra com ele e sai com ele, ou quando a pessoa deixa a luta. */
export function connectBossMusic(events: GameEventBus, audio: Pick<AudioPort, 'playMusic'>): void {
  const stop = (): void => {
    audio.playMusic(null);
  };
  events.on('BossArrived', () => {
    audio.playMusic('boss');
  });
  events.on('BossDefeated', stop);
  events.on('GameStateChanged', ({ to }) => {
    // Pausar não é deixar a luta.
    if (to !== 'playing' && to !== 'paused' && to !== 'level_completed') stop();
  });
}
