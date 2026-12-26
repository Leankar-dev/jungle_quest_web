import { type GameEventBus } from '@application/events/GameEvent';
import { type LevelLayout } from '@application/levels/LevelLayout';
import { ENDING } from './boss/bossConfig';

/**
 * A cena entre cumprir o objetivo e ver o resultado: o baú se abre, ou o chefe desmorona e o portal
 * acende. A vitória já está salva quando ela começa; aqui só passa o tempo.
 */
export class LevelEnding {
  private seconds: number | null = null;

  constructor(
    private readonly layout: Pick<LevelLayout, 'boss' | 'exit'>,
    private readonly events: GameEventBus,
    private readonly onPortal: () => void,
  ) {}

  /** Desde que o objetivo foi cumprido; nulo antes disso. */
  get secondsSinceGoal(): number | null {
    return this.seconds;
  }

  get isPlaying(): boolean {
    return this.seconds !== null && this.seconds < this.duration;
  }

  start(): void {
    this.seconds = 0;
    const { exit } = this.layout;
    if (exit?.kind !== 'chest') return;
    this.events.publish({ type: 'WorldCue', cue: 'chest_open', position: exit.position });
  }

  /** Devolve a velocidade do tempo: o golpe que derruba um chefe passa devagar. */
  update(deltaSeconds: number): number {
    if (this.seconds === null) return 1;
    const before = this.seconds;
    this.seconds += deltaSeconds;
    const { boss, exit } = this.layout;
    if (!boss) return 1;
    if (exit && before < ENDING.portalSeconds && this.seconds >= ENDING.portalSeconds) {
      this.onPortal();
      this.events.publish({ type: 'WorldCue', cue: 'portal_open', position: exit.position });
    }
    return before < ENDING.slowSeconds ? ENDING.slowScale : 1;
  }

  private get duration(): number {
    if (this.layout.boss) return ENDING.bossSeconds;
    return this.layout.exit?.kind === 'chest' ? ENDING.chestSeconds : 0;
  }
}
