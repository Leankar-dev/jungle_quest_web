import { type Platform } from '@application/levels/LevelLayout';
import { covers, platformSurface } from '@application/levels/surfaces';
import { type Vec3 } from '@domain/shared/Vec3';

export type CollapsePhase = 'steady' | 'shaking' | 'gone';

export const COLLAPSE = {
  /** Do toque até cair. */
  shakeSeconds: 0.8,
  /** De quando cai até voltar. */
  goneSeconds: 4,
} as const;

/** 48 × (1/60) não dá exatamente 0,8 no computador; sem folga, um passo se perderia. */
const ROUNDING_SLACK = 1e-9;
/** O corpo tem largura: a ponta do pé fora da borda ainda pisa. */
const FOOT_REACH = 0.3;
const HEIGHT_TOLERANCE = 0.15;

/** Treme ao primeiro toque, cai e volta. Depois de tocada, sair de cima não a salva. */
export class CollapsingPlatform {
  private current: CollapsePhase = 'steady';
  private seconds = 0;

  constructor(readonly platform: Platform) {}

  get phase(): CollapsePhase {
    return this.current;
  }

  get secondsInPhase(): number {
    return this.seconds;
  }

  /** Devolve a fase nova, só no passo em que ela muda. */
  update(deltaSeconds: number, isTouched: boolean): CollapsePhase | null {
    this.seconds += deltaSeconds;
    const next = this.next(isTouched);
    if (next === this.current) return null;
    this.current = next;
    this.seconds = 0;
    return next;
  }

  holds({ x, y, z }: Vec3): boolean {
    const { platform } = this;
    return (
      Math.abs(y - platform.position.y) <= HEIGHT_TOLERANCE &&
      covers(platformSurface(platform, platform.position), x, z, -FOOT_REACH)
    );
  }

  private next(isTouched: boolean): CollapsePhase {
    switch (this.current) {
      case 'steady':
        return isTouched ? 'shaking' : 'steady';
      case 'shaking':
        return this.lasted(COLLAPSE.shakeSeconds) ? 'gone' : 'shaking';
      case 'gone':
        return this.lasted(COLLAPSE.goneSeconds) ? 'steady' : 'gone';
    }
  }

  private lasted(duration: number): boolean {
    return this.seconds >= duration - ROUNDING_SLACK;
  }
}
