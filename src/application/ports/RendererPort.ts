import { type LevelId } from '@domain/shared/ids';

export interface RendererPort {
  /** Carrega o que a fase precisa. `onProgress` recebe de 0 a 1. */
  loadLevel(id: LevelId, onProgress: (fraction: number) => void): Promise<void>;
  /** Desenha entre os dois últimos passos: 0 é o penúltimo, 1 é o último. */
  render(alpha: number): void;
  unloadLevel(): void;
  dispose(): void;
}
