import { type FrameScheduler } from '@application/ports/FrameScheduler';

export const FIXED_STEP_SECONDS = 1 / 60;
/** Acima disso o tempo é descartado: o jogo fica lento em vez de travar tentando alcançar. */
export const MAX_FRAME_SECONDS = 0.25;
/** 6 × (1/60) não dá exatamente 0,1 no computador; sem folga, um passo se perderia. */
const ROUNDING_SLACK = 1e-9;

export interface GameLoopOptions {
  readonly scheduler: FrameScheduler;
  /** Avança a simulação sempre pelo mesmo intervalo. */
  readonly update: (deltaSeconds: number) => void;
  /** Desenha. `alpha` (0 a 1) diz quanto do próximo passo já passou. */
  readonly render: (alpha: number) => void;
}

export class GameLoop {
  /** Abaixo de 1, o jogo anda mais devagar. Os passos continuam do mesmo tamanho. */
  speed = 1;
  private status: 'stopped' | 'running' | 'paused' = 'stopped';
  private lastTimeMs: number | null = null;
  private accumulator = 0;
  private cancelFrame: (() => void) | null = null;

  constructor(private readonly options: GameLoopOptions) {}

  start(): void {
    if (this.status !== 'stopped') return;
    this.accumulator = 0;
    this.run();
  }

  pause(): void {
    if (this.status === 'running') this.halt('paused');
  }

  resume(): void {
    if (this.status === 'paused') this.run();
  }

  stop(): void {
    this.halt('stopped');
  }

  private run(): void {
    this.status = 'running';
    // O tempo parado não conta: o próximo quadro só marca a hora.
    this.lastTimeMs = null;
    this.scheduleFrame();
  }

  private halt(status: 'paused' | 'stopped'): void {
    this.status = status;
    this.cancelFrame?.();
    this.cancelFrame = null;
  }

  private scheduleFrame(): void {
    this.cancelFrame ??= this.options.scheduler.request((timeMs) => {
      this.cancelFrame = null;
      this.frame(timeMs);
    });
  }

  private frame(timeMs: number): void {
    const elapsed = this.lastTimeMs === null ? 0 : (timeMs - this.lastTimeMs) / 1000;
    this.lastTimeMs = timeMs;
    this.accumulator += Math.min(Math.max(0, elapsed), MAX_FRAME_SECONDS) * this.speed;

    while (this.isRunning() && this.accumulator >= FIXED_STEP_SECONDS - ROUNDING_SLACK) {
      this.accumulator = Math.max(0, this.accumulator - FIXED_STEP_SECONDS);
      this.options.update(FIXED_STEP_SECONDS);
    }
    this.options.render(this.accumulator / FIXED_STEP_SECONDS);

    // Só depois de tudo dar certo: se um passo lançar erro, o laço para em vez de repeti-lo.
    if (this.isRunning()) this.scheduleFrame();
  }

  /** Método, e não comparação direta: update() pode pausar o laço no meio do quadro. */
  private isRunning(): boolean {
    return this.status === 'running';
  }
}
