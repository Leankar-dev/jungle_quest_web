import { type LavaSettings } from '@application/levels/LevelLayout';
import { lerp } from '../player/smoothing';

export const TIDE = {
  /** Depois de um erro, a lava desce até esta distância abaixo de onde o jogador volta. */
  mercyMeters: 4.5,
  /** E espera este tempo antes de voltar a subir. */
  mercySeconds: 2,
} as const;

/** A altura da lava. Parada em quase todas as fases; em outras, sobe. */
export class LavaTide {
  private current: number;
  private previous: number;
  private waitSeconds: number;
  private rise: LavaSettings['rise'];

  constructor(private readonly settings: LavaSettings) {
    this.current = this.previous = settings.level;
    this.rise = settings.rise;
    this.waitSeconds = settings.rise?.delaySeconds ?? 0;
  }

  get height(): number {
    return this.current;
  }

  heightAt(alpha: number): number {
    return lerp(this.previous, this.current, alpha);
  }

  /** O chefe do vulcão chama a maré no meio da luta. */
  raise(to: number, speed: number): void {
    this.rise = { to, speed, delaySeconds: 0 };
    this.waitSeconds = 0;
  }

  update(deltaSeconds: number): void {
    this.previous = this.current;
    const { rise } = this;
    if (!rise) return;
    this.waitSeconds -= deltaSeconds;
    if (this.waitSeconds > 0) return;
    this.current = Math.min(rise.to, this.current + rise.speed * deltaSeconds);
  }

  /** Perdoa um erro: quem volta ao chão seguro ganha tempo para tentar de novo. */
  retreatFrom(feetY: number): void {
    const { level } = this.settings;
    if (!this.rise) return;
    this.current = Math.min(this.current, Math.max(level, feetY - TIDE.mercyMeters));
    this.waitSeconds = Math.max(this.waitSeconds, TIDE.mercySeconds);
  }
}
