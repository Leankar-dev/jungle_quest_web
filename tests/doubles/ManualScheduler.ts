import { type FrameScheduler } from '@application/ports/FrameScheduler';

/** Quadros disparados à mão: o teste decide quando e com que relógio. */
export class ManualScheduler implements FrameScheduler {
  private pending: ((timeMs: number) => void)[] = [];

  get pendingFrames(): number {
    return this.pending.length;
  }

  request(callback: (timeMs: number) => void): () => void {
    this.pending.push(callback);
    return () => {
      this.pending = this.pending.filter((candidate) => candidate !== callback);
    };
  }

  frame(timeMs: number): void {
    const callbacks = this.pending;
    this.pending = [];
    for (const callback of callbacks) callback(timeMs);
  }
}
