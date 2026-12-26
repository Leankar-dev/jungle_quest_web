import { assertSeconds } from '@domain/shared/assert';
import { err, ok, type Result } from '@domain/shared/Result';
import { Hearts } from './Hearts';
import { Lives } from './Lives';
import { type DamageSource, type PlayerEvent } from './PlayerEvent';

export const INVINCIBILITY_SECONDS = 1.2;

/** Novo estado e o que aconteceu. Lista vazia = a ação não teve efeito. */
export interface VitalsChange {
  readonly vitals: PlayerVitals;
  readonly events: readonly PlayerEvent[];
}

export type RespawnError = 'still_standing' | 'no_lives_left';

export class PlayerVitals {
  private constructor(
    readonly hearts: Hearts,
    readonly lives: Lives,
    private readonly invincibleSeconds: number,
  ) {}

  static initial(lives: Lives = Lives.initial(), maxHearts?: number): PlayerVitals {
    return new PlayerVitals(Hearts.full(maxHearts), lives, 0);
  }

  get isInvincible(): boolean {
    return this.invincibleSeconds > 0;
  }

  /** Sem corações: não sofre nem se cura até renascer. */
  get isDown(): boolean {
    return this.hearts.isEmpty;
  }

  get isGameOver(): boolean {
    return this.isDown && this.lives.isEmpty;
  }

  tick(deltaSeconds: number): PlayerVitals {
    assertSeconds(deltaSeconds, 'Intervalo');
    if (!this.isInvincible) return this;
    const left = Math.max(0, this.invincibleSeconds - deltaSeconds);
    return new PlayerVitals(this.hearts, this.lives, left);
  }

  damage(amount = 1): VitalsChange {
    return this.isInvincible ? this.unchanged() : this.loseHearts(amount, 'hit');
  }

  /** Vazio e lava ignoram a invencibilidade; senão, bastaria levar um golpe para atravessá-los. */
  fall(): VitalsChange {
    return this.loseHearts(1, 'fall');
  }

  heal(amount = 1): VitalsChange {
    if (this.isDown || this.hearts.isFull) return this.unchanged();
    const hearts = this.hearts.heal(amount);
    return {
      vitals: new PlayerVitals(hearts, this.lives, this.invincibleSeconds),
      events: [{ type: 'PlayerHealed', heartsLeft: hearts.current }],
    };
  }

  gainLife(): VitalsChange {
    const lives = this.lives.gain();
    if (lives.count === this.lives.count) return this.unchanged();
    return {
      vitals: new PlayerVitals(this.hearts, lives, this.invincibleSeconds),
      events: [{ type: 'LifeGained', livesLeft: lives.count }],
    };
  }

  respawn(): Result<PlayerVitals, RespawnError> {
    if (!this.isDown) return err('still_standing');
    if (this.lives.isEmpty) return err('no_lives_left');
    return ok(new PlayerVitals(this.hearts.refill(), this.lives, 0));
  }

  private loseHearts(amount: number, source: DamageSource): VitalsChange {
    const hearts = this.hearts.damage(amount);
    const heartsLost = this.hearts.current - hearts.current;
    if (heartsLost === 0) return this.unchanged();

    const hurt: PlayerEvent = {
      type: 'PlayerHurt',
      heartsLost,
      heartsLeft: hearts.current,
      source,
    };
    if (!hearts.isEmpty) {
      return {
        vitals: new PlayerVitals(hearts, this.lives, INVINCIBILITY_SECONDS),
        events: [hurt],
      };
    }

    const lives = this.lives.lose();
    const lifeLost: PlayerEvent = { type: 'LifeLost', livesLeft: lives.count };
    return {
      vitals: new PlayerVitals(hearts, lives, 0),
      events: lives.isEmpty ? [hurt, lifeLost, { type: 'GameOver' }] : [hurt, lifeLost],
    };
  }

  private unchanged(): VitalsChange {
    return { vitals: this, events: [] };
  }
}
