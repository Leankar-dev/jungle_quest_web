import { type FrameScheduler } from '@application/ports/FrameScheduler';

export class BrowserFrameScheduler implements FrameScheduler {
  request(callback: (timeMs: number) => void): () => void {
    const id = requestAnimationFrame(callback);
    return () => {
      cancelAnimationFrame(id);
    };
  }
}
