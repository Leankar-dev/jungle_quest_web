export interface VoiceLimits {
  /** Dois golpes no mesmo quadro somariam o volume e estourariam o som. */
  readonly minGapMs: number;
  /** Quantos iguais podem soar juntos. */
  readonly maxAtOnce: number;
}

/** Diz se mais um som igual ainda cabe. Dez rastejantes avisando juntos não viram dez sons. */
export class VoiceLimiter {
  private readonly started = new Map<string, number>();
  private readonly active = new Map<string, number>();

  constructor(private readonly limits: VoiceLimits) {}

  /** Se couber, já ocupa o lugar. Avise com `end` quando o som terminar. */
  tryStart(name: string, nowMs: number): boolean {
    const { minGapMs, maxAtOnce } = this.limits;
    const active = this.activeOf(name);
    if (active >= maxAtOnce) return false;
    if (nowMs - (this.started.get(name) ?? -Infinity) < minGapMs) return false;
    this.started.set(name, nowMs);
    this.active.set(name, active + 1);
    return true;
  }

  end(name: string): void {
    this.active.set(name, Math.max(0, this.activeOf(name) - 1));
  }

  activeOf(name: string): number {
    return this.active.get(name) ?? 0;
  }
}
