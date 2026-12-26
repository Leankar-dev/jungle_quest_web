import { assertSeconds } from '@domain/shared/assert';
import { type WorldId } from '@domain/shared/ids';
import { err, ok, type Result } from '@domain/shared/Result';
import { Health } from './Health';

export const BOSS_HEALTH: Readonly<Record<WorldId, number>> = {
  forest: 6,
  desert: 8,
  ice: 10,
  volcano: 12,
};
export const BOSS_STUN_SECONDS = 3;
/**
 * O núcleo se fecha depois de tantos golpes, mesmo antes dos 3 s. Sem limite, quem bate depressa
 * venceria em duas aberturas e nem veria a segunda metade da luta.
 */
export const BOSS_HITS_PER_STUN = 2;
const DAMAGE_PER_HIT = 1;

export type BossState = 'idle' | 'warning' | 'attacking' | 'recovering' | 'stunned' | 'defeated';

/** O golpe só existe depois do aviso. Atordoar e derrotar têm métodos próprios. */
const NEXT_STATE: Readonly<Record<BossState, BossState | null>> = {
  idle: 'warning',
  warning: 'attacking',
  attacking: 'recovering',
  recovering: 'idle',
  stunned: null,
  defeated: null,
};

export type BossEvent =
  | { readonly type: 'BossStunned' }
  | { readonly type: 'BossHitBlocked' }
  | { readonly type: 'BossHurt'; readonly healthLeft: number }
  | { readonly type: 'BossEnraged' }
  | { readonly type: 'BossDefeated' };

export interface BossChange {
  readonly boss: Boss;
  readonly events: readonly BossEvent[];
}

export class Boss {
  private constructor(
    readonly world: WorldId,
    readonly health: Health,
    readonly state: BossState,
    private readonly stunSecondsLeft: number,
    private readonly hitsLeft: number,
  ) {}

  static spawn(world: WorldId): Boss {
    return new Boss(world, Health.full(BOSS_HEALTH[world]), 'idle', 0, 0);
  }

  /** Derivado do estado, e não guardado à parte: os dois não têm como se contradizer. */
  get isVulnerable(): boolean {
    return this.state === 'stunned';
  }

  /** Libera o golpe extra. */
  get isEnraged(): boolean {
    return this.health.isHalfOrLess;
  }

  moveTo(next: BossState): Result<Boss, 'invalid_transition'> {
    if (NEXT_STATE[this.state] !== next) return err('invalid_transition');
    return ok(new Boss(this.world, this.health, next, 0, 0));
  }

  stun(): BossChange {
    if (this.state === 'stunned' || this.state === 'defeated') return { boss: this, events: [] };
    return {
      boss: new Boss(this.world, this.health, 'stunned', BOSS_STUN_SECONDS, BOSS_HITS_PER_STUN),
      events: [{ type: 'BossStunned' }],
    };
  }

  /** Solta-se antes da hora: a abertura se perde. */
  breakFree(): Boss {
    return this.isVulnerable ? new Boss(this.world, this.health, 'idle', 0, 0) : this;
  }

  tick(deltaSeconds: number): Boss {
    assertSeconds(deltaSeconds, 'Intervalo');
    if (this.state !== 'stunned') return this;
    const left = this.stunSecondsLeft - deltaSeconds;
    return left > 0
      ? new Boss(this.world, this.health, 'stunned', left, this.hitsLeft)
      : new Boss(this.world, this.health, 'idle', 0, 0);
  }

  hit(): BossChange {
    if (this.state === 'defeated') return { boss: this, events: [] };
    if (!this.isVulnerable) return { boss: this, events: [{ type: 'BossHitBlocked' }] };

    const health = this.health.damage(DAMAGE_PER_HIT);
    const hurt: BossEvent = { type: 'BossHurt', healthLeft: health.current };
    if (health.isDepleted) {
      return {
        boss: new Boss(this.world, health, 'defeated', 0, 0),
        events: [hurt, { type: 'BossDefeated' }],
      };
    }
    const hitsLeft = this.hitsLeft - 1;
    const boss =
      hitsLeft > 0
        ? new Boss(this.world, health, 'stunned', this.stunSecondsLeft, hitsLeft)
        : new Boss(this.world, health, 'idle', 0, 0);
    const justEnraged = boss.isEnraged && !this.isEnraged;
    return { boss, events: justEnraged ? [hurt, { type: 'BossEnraged' }] : [hurt] };
  }
}
