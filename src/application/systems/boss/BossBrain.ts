import { type RandomSource } from '@application/ports/RandomSource';
import { Boss, type BossEvent, type BossState } from '@domain/combat/Boss';
import {
  ATTACK_SECONDS,
  type AttackChoice,
  type AttackKind,
  BOSS,
  type BossConfig,
} from './bossConfig';

/**
 * `arriving`, `walking` e `enraging` são, para as regras, o mesmo "parado" do domínio: ele só
 * precisa saber quando o golpe foi avisado e quando o núcleo está exposto.
 */
export type BossPhase =
  | 'arriving'
  | 'walking'
  | 'warning'
  | 'attacking'
  | 'recovering'
  | 'stunned'
  | 'enraging'
  | 'defeated';

const ROUNDING_SLACK = 1e-9;

/** A máquina de estados de todos os chefes. Só decide e conta tempo; não conhece o cenário. */
export class BossBrain {
  private boss: Boss;
  private current: BossPhase = 'arriving';
  private seconds = 0;
  private chosen: AttackKind | null = null;
  private repeats = 0;
  private roarPending = false;

  constructor(
    private readonly config: BossConfig,
    private readonly random: RandomSource,
  ) {
    this.boss = Boss.spawn(config.world);
  }

  get phase(): BossPhase {
    return this.current;
  }

  get secondsInPhase(): number {
    return this.seconds;
  }

  /** Fim do aviso: não mira mais, e dá para escapar. */
  get isAimLocked(): boolean {
    return this.lasted(this.times.warning - BOSS.aimLockSeconds);
  }

  /** O golpe em andamento, ou o último. */
  get attack(): AttackKind | null {
    return this.chosen;
  }

  get health(): number {
    return this.boss.health.current;
  }

  get isEnraged(): boolean {
    return this.boss.isEnraged;
  }

  /** `distance` nula: não há quem atacar, e ele espera. Devolve a fase nova, no passo em que muda. */
  update(deltaSeconds: number, distance: number | null): BossPhase | null {
    this.seconds += deltaSeconds;
    this.boss = this.boss.tick(deltaSeconds);
    const next = this.next(distance);
    if (next === this.current) return null;
    this.enter(next);
    return next;
  }

  /** A apresentação já foi vista. */
  skipArrival(): boolean {
    if (this.current !== 'arriving' || this.seconds < BOSS.skipAfterSeconds) return false;
    this.seconds = Math.max(this.seconds, BOSS.arrivalSeconds);
    return true;
  }

  /** A investida acaba quando bate em algo, e não por tempo. */
  endAttack(): void {
    if (this.current === 'attacking') this.enter('recovering');
  }

  stun(): readonly BossEvent[] {
    if (this.current === 'arriving') return [];
    const { boss, events } = this.boss.stun();
    this.boss = boss;
    if (events.length > 0) this.enter('stunned');
    return events;
  }

  /** Perdeu-se a abertura: no próximo passo, ele volta a andar. */
  breakFree(): void {
    this.boss = this.boss.breakFree();
  }

  hit(): readonly BossEvent[] {
    const { boss, events } = this.boss.hit();
    this.boss = boss;
    if (events.some(({ type }) => type === 'BossEnraged')) this.roarPending = true;
    if (events.some(({ type }) => type === 'BossDefeated')) this.enter('defeated');
    return events;
  }

  private next(distance: number | null): BossPhase {
    switch (this.current) {
      case 'arriving':
        return this.lasted(BOSS.arrivalSeconds) ? 'walking' : 'arriving';
      case 'walking': {
        const [calm, enraged] = this.config.restSeconds;
        const isReady = this.lasted(this.isEnraged ? enraged : calm);
        if (!isReady || distance === null) return 'walking';
        this.choose(distance);
        return 'warning';
      }
      case 'warning':
        return this.lasted(this.times.warning) ? 'attacking' : 'warning';
      case 'attacking':
        // Pancada e arremesso acontecem em um instante; a investida avisa quando terminou.
        return this.chosen === 'charge' ? 'attacking' : 'recovering';
      case 'recovering':
        return this.lasted(this.times.recover) ? 'walking' : 'recovering';
      case 'stunned':
        if (this.boss.isVulnerable) return 'stunned';
        return this.roarPending ? 'enraging' : 'walking';
      case 'enraging':
        return this.lasted(BOSS.roarSeconds) ? 'walking' : 'enraging';
      case 'defeated':
        return 'defeated';
    }
  }

  private enter(phase: BossPhase): void {
    this.current = phase;
    this.seconds = 0;
    if (phase === 'enraging') this.roarPending = false;
    const state = DOMAIN_STATE[phase];
    if (!state || this.boss.state === state) return;
    const moved = this.boss.moveTo(state);
    if (!moved.ok) throw new Error(`Chefe não pode ir de ${this.boss.state} para ${state}`);
    this.boss = moved.value;
  }

  /** Sorteia entre os que servem à distância. Repetir demais deixaria a luta previsível. */
  private choose(distance: number): void {
    const { attacks } = this.config;
    const fresh = attacks.filter(
      ({ kind }) => kind !== this.chosen || this.repeats < BOSS.maxRepeats,
    );
    const inRange = fresh.filter((a) => distance >= a.minDistance && distance <= a.maxDistance);
    const kind = this.draw(inRange.length > 0 ? inRange : fresh);
    this.repeats = kind === this.chosen ? this.repeats + 1 : 1;
    this.chosen = kind;
  }

  private draw(options: readonly AttackChoice[]): AttackKind {
    let left = this.random.next() * options.reduce((total, { weight }) => total + weight, 0);
    const drawn = options.find(({ weight }) => (left -= weight) < 0) ?? options.at(-1);
    if (!drawn) throw new Error('Um chefe precisa de pelo menos dois golpes');
    return drawn.kind;
  }

  private get times() {
    return ATTACK_SECONDS[this.chosen ?? 'slam'];
  }

  private lasted(duration: number): boolean {
    return this.seconds >= duration - ROUNDING_SLACK;
  }
}

/** Atordoado e derrotado têm métodos próprios no domínio. */
const DOMAIN_STATE: Readonly<Record<BossPhase, BossState | null>> = {
  arriving: 'idle',
  walking: 'idle',
  enraging: 'idle',
  warning: 'warning',
  attacking: 'attacking',
  recovering: 'recovering',
  stunned: null,
  defeated: null,
};
