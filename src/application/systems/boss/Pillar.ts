import { type PillarElement } from '@application/levels/LevelLayout';
import { type Vec3 } from '@domain/shared/Vec3';
import { PILLAR } from './bossConfig';

export type PillarPhase = 'standing' | 'gone' | 'rising';

/** Quebra com a investida e volta a nascer: a arena nunca fica sem como vencer. */
export class Pillar {
  private current: PillarPhase = 'standing';
  private seconds = 0;

  constructor(readonly element: PillarElement) {}

  get phase(): PillarPhase {
    return this.current;
  }

  get isStanding(): boolean {
    return this.current === 'standing';
  }

  get secondsInPhase(): number {
    return this.seconds;
  }

  /** 0: ainda sob o chão; 1: inteiro. */
  get risen(): number {
    if (this.current === 'rising') return Math.min(1, this.seconds / PILLAR.riseSeconds);
    return this.isStanding ? 1 : 0;
  }

  /** Distância até o centro, no plano. */
  distanceTo({ x, z }: Vec3): number {
    const { position } = this.element;
    return Math.hypot(x - position.x, z - position.z);
  }

  smash(): void {
    this.enter('gone');
  }

  /** `isClear`: ninguém em cima do lugar. Devolve a fase nova, no passo em que muda. */
  update(deltaSeconds: number, isClear: boolean): PillarPhase | null {
    this.seconds += deltaSeconds;
    if (this.current === 'gone' && this.seconds >= PILLAR.goneSeconds && isClear) {
      return this.enter('rising');
    }
    if (this.current === 'rising') {
      // Alguém entrou no caminho: espera embaixo, em vez de empurrar.
      if (!isClear) return this.enter('gone', PILLAR.goneSeconds);
      if (this.seconds >= PILLAR.riseSeconds) return this.enter('standing');
    }
    return null;
  }

  private enter(phase: PillarPhase, seconds = 0): PillarPhase {
    this.current = phase;
    this.seconds = seconds;
    return phase;
  }
}
