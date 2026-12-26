import { type LevelLayout } from '@application/levels/LevelLayout';
import { type LevelScene } from '@application/ports/LevelScene';

export class FakeLevelScene implements LevelScene {
  readonly prepared: LevelLayout[] = [];
  crash: Error | null = null;
  onPrepare: (layout: LevelLayout) => Promise<void> = () => Promise.resolve();

  async prepare(layout: LevelLayout): Promise<void> {
    if (this.crash) throw this.crash;
    await this.onPrepare(layout);
    this.prepared.push(layout);
  }
}
