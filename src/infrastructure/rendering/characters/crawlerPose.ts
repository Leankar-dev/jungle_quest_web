import { CRAWLER } from '@application/systems/combat/combatConfig';
import { type CrawlerFrame } from '@application/systems/combat/CrawlerActor';

export type CrawlerClip = 'idle' | 'walk' | 'attack' | 'death';

export interface CrawlerPose {
  readonly clip: CrawlerClip;
  /** Instante exato do clipe; nulo deixa o clipe correr sozinho. */
  readonly time: number | null;
  readonly timeScale: number;
}

/** Até aqui o clipe `attack` recolhe o corpo; depois, ele se lança e acerta em 0,40 s. */
const CLIP_WINDUP_SECONDS = 0.28;
const ATTACK_CLIP_SECONDS = 0.75;
/** Medido no modelo: velocidade para a qual os passos de `walk` foram feitos. */
const WALK_NATURAL_SPEED = 1.4;
const MOVING_SPEED = 0.2;

/** Traduz o estado em animação. O aviso estica ou encolhe com `windupSeconds`. */
export function crawlerPose({ state, secondsInState, speed }: CrawlerFrame): CrawlerPose {
  const at = (clip: CrawlerClip, time: number): CrawlerPose => ({ clip, time, timeScale: 0 });
  switch (state) {
    case 'windup':
      return at('attack', (secondsInState / CRAWLER.windupSeconds) * CLIP_WINDUP_SECONDS);
    case 'lunge':
      return at('attack', CLIP_WINDUP_SECONDS + secondsInState);
    case 'recover': {
      const time =
        CLIP_WINDUP_SECONDS + CRAWLER.strikeSeconds + CRAWLER.strikeWindow + secondsInState;
      if (time < ATTACK_CLIP_SECONDS) return at('attack', time);
      break;
    }
    case 'dead':
      return at('death', secondsInState);
    case 'patrol':
    case 'notice':
    case 'chase':
    case 'hurt':
      break;
  }
  // Atordoado, desliza com o golpe: não são passos.
  if (speed < MOVING_SPEED || state === 'hurt') return { clip: 'idle', time: null, timeScale: 1 };
  return { clip: 'walk', time: null, timeScale: speed / WALK_NATURAL_SPEED };
}
