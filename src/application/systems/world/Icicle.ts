import { type IcicleHazard } from '@application/levels/LevelLayout';
import { type Vec3 } from '@domain/shared/Vec3';

export type IciclePhase = 'hanging' | 'shaking' | 'falling' | 'broken';

export const ICICLE = {
  /** Medido no modelo, do teto à ponta. */
  length: 1.7,
  /** Passar por baixo a esta distância solta a estalactite. */
  triggerRadius: 1.5,
  /** O aviso: tempo para ver a sombra e sair. */
  shakeSeconds: 0.7,
  gravity: 25,
  /** Raio em que fere, já no chão ou no caminho. */
  hitRadius: 0.75,
  /** Volta a crescer depois de quebrar. */
  regrowSeconds: 6,
} as const;

const ROUNDING_SLACK = 1e-9;

/** Pende do teto, treme quando alguém passa embaixo e cai. */
export class Icicle {
  private current: IciclePhase = 'hanging';
  private seconds = 0;
  private dropped = 0;
  private isLoose = false;

  constructor(
    readonly hazard: IcicleHazard,
    readonly floorY: number,
  ) {}

  get phase(): IciclePhase {
    return this.current;
  }

  get secondsInPhase(): number {
    return this.seconds;
  }

  /** Quantos metros já caiu. */
  get drop(): number {
    return this.dropped;
  }

  get tipY(): number {
    return this.hazard.position.y - ICICLE.length - this.dropped;
  }

  /** Uma pancada no chão a soltou. */
  loosen(): boolean {
    if (this.current !== 'hanging') return false;
    this.isLoose = true;
    return true;
  }

  /** `player` nulo: não há quem ferir. Devolve a fase nova, só no passo em que ela muda. */
  update(deltaSeconds: number, player: Vec3 | null): IciclePhase | null {
    this.seconds += deltaSeconds;
    const { current } = this;
    if (current === 'falling') {
      const fallen = (ICICLE.gravity * this.seconds ** 2) / 2;
      this.dropped = Math.min(fallen, this.hazard.position.y - ICICLE.length - this.floorY);
    }
    const next = this.next(player);
    if (next === current) return null;
    this.current = next;
    this.seconds = 0;
    this.isLoose = false;
    if (next === 'hanging') this.dropped = 0;
    return next;
  }

  /** A ponta alcança este corpo, de pés em `feet` e com esta altura? */
  hits({ x, y, z }: Vec3, bodyHeight: number, bodyRadius: number): boolean {
    const { position } = this.hazard;
    return (
      this.current === 'falling' &&
      this.tipY <= y + bodyHeight &&
      this.hazard.position.y - this.dropped >= y &&
      Math.hypot(x - position.x, z - position.z) <= ICICLE.hitRadius + bodyRadius
    );
  }

  private next(player: Vec3 | null): IciclePhase {
    switch (this.current) {
      case 'hanging':
        return this.isLoose || (player && this.isUnder(player)) ? 'shaking' : 'hanging';
      case 'shaking':
        return this.lasted(ICICLE.shakeSeconds) ? 'falling' : 'shaking';
      case 'falling':
        return this.tipY <= this.floorY + ROUNDING_SLACK ? 'broken' : 'falling';
      case 'broken':
        return this.lasted(ICICLE.regrowSeconds) ? 'hanging' : 'broken';
    }
  }

  private isUnder({ x, y, z }: Vec3): boolean {
    const { position } = this.hazard;
    return (
      y < this.tipY &&
      y >= this.floorY - 0.5 &&
      Math.hypot(x - position.x, z - position.z) <= ICICLE.triggerRadius
    );
  }

  private lasted(duration: number): boolean {
    return this.seconds >= duration - ROUNDING_SLACK;
  }
}
