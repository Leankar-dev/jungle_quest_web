import { type GameEventBus } from '@application/events/GameEvent';
import { type GameState } from '@application/events/GameState';
import { type AudioPort } from '@application/ports/AudioPort';
import { worldOf, type WorldId } from '@domain/shared/ids';

/** Enquanto estes durarem, a música fica ao fundo. */
const QUIET_STATES: ReadonlySet<GameState> = new Set(['paused', 'level_completed', 'game_over']);
/** Um sino curto precisa de espaço para ser ouvido. */
const MOMENT_SECONDS = 2.2;
/** A abertura mostra uma floresta viva: ela também soa. */
const TITLE_AMBIENCE: WorldId = 'forest';

type MusicPort = Pick<AudioPort, 'playMusic' | 'playAmbience' | 'duckMusic'>;

export function startTitleMusic(audio: Pick<AudioPort, 'playMusic' | 'playAmbience'>): void {
  audio.playMusic('menu');
  audio.playAmbience(TITLE_AMBIENCE);
}

/** Decide o que toca em cada momento. Como trocar sem corte é problema de quem toca. */
export function connectMusic(events: GameEventBus, audio: MusicPort): void {
  let world: WorldId = TITLE_AMBIENCE;
  const explore = (): void => {
    audio.playMusic(world);
  };
  events.on('GameStateChanged', ({ to }) => {
    audio.duckMusic(QUIET_STATES.has(to) ? Infinity : 0);
    // Durante o carregamento continua o que tocava: silêncio pareceria travamento.
    if (to === 'menu') startTitleMusic(audio);
    if (to !== 'map') return;
    audio.playMusic('menu');
    audio.playAmbience(null);
  });
  events.on('LevelStarted', ({ levelId }) => {
    world = worldOf(levelId);
    explore();
    audio.playAmbience(world);
  });
  events.on('BossArrived', () => {
    audio.playMusic('boss');
  });
  events.on('BossDefeated', explore);

  const moment = (): void => {
    audio.duckMusic(MOMENT_SECONDS);
  };
  events.on('PortalOpened', moment);
  events.on('CheckpointActivated', moment);
  events.on('LifeGained', moment);
}
