import { CRAWLER } from './combatConfig';

/**
 * patrol → notice → chase → windup → lunge → recover → chase...
 * Um golpe leva a `hurt` de qualquer estado, e a morte é o fim da linha.
 */
export type CrawlerState =
  'patrol' | 'notice' | 'chase' | 'windup' | 'lunge' | 'recover' | 'hurt' | 'dead';

export interface CrawlerSenses {
  readonly seesPlayer: boolean;
  /** Perto e de frente: dá para dar o bote. */
  readonly inReach: boolean;
  /** Longe demais da sua área, ou o jogador caiu: não vale mais perseguir. */
  readonly mustGiveUp: boolean;
}

/** 17 × (1/60) não dá exatamente 0,28 no computador; sem folga, um passo se perderia. */
const ROUNDING_SLACK = 1e-9;
const LUNGE_SECONDS = CRAWLER.strikeSeconds + CRAWLER.strikeWindow;

/** Decide em que estado o rastejante está. Não anda, não gira e não conhece a física. */
export class CrawlerBrain {
  private current: CrawlerState = 'patrol';
  private seconds = 0;
  private sinceSeen = Infinity;

  get state(): CrawlerState {
    return this.current;
  }

  get secondsInState(): number {
    return this.seconds;
  }

  update(deltaSeconds: number, senses: CrawlerSenses): void {
    this.seconds += deltaSeconds;
    this.sinceSeen = senses.seesPlayer ? 0 : this.sinceSeen + deltaSeconds;
    const next = this.next(senses);
    if (next !== this.current) this.enter(next);
  }

  hurt(): void {
    if (this.current === 'dead') return;
    // Levar um golpe denuncia o jogador, mesmo pelas costas.
    this.sinceSeen = 0;
    this.enter('hurt');
  }

  die(): void {
    this.enter('dead');
  }

  /** Cada estado só conhece as próprias saídas. */
  private next({ seesPlayer, inReach, mustGiveUp }: CrawlerSenses): CrawlerState {
    const lostPlayer = mustGiveUp || this.lasted(this.sinceSeen, CRAWLER.memorySeconds);
    switch (this.current) {
      case 'patrol':
        return seesPlayer && !mustGiveUp ? 'notice' : 'patrol';
      case 'notice':
        return this.after(CRAWLER.noticeSeconds, 'chase');
      case 'chase':
        if (lostPlayer) return 'patrol';
        return seesPlayer && inReach ? 'windup' : 'chase';
      case 'windup':
        return this.after(CRAWLER.windupSeconds, 'lunge');
      case 'lunge':
        return this.after(LUNGE_SECONDS, 'recover');
      case 'recover':
        return this.after(CRAWLER.recoverSeconds, lostPlayer ? 'patrol' : 'chase');
      case 'hurt':
        return this.after(CRAWLER.staggerSeconds, lostPlayer ? 'patrol' : 'chase');
      case 'dead':
        return 'dead';
    }
  }

  private after(duration: number, next: CrawlerState): CrawlerState {
    return this.lasted(this.seconds, duration) ? next : this.current;
  }

  private lasted(seconds: number, duration: number): boolean {
    return seconds >= duration - ROUNDING_SLACK;
  }

  private enter(state: CrawlerState): void {
    this.current = state;
    this.seconds = 0;
  }
}
