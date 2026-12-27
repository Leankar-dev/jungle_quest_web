import { type FrameScheduler } from '@application/ports/FrameScheduler';
import { BrowserFrameScheduler } from '@infrastructure/system/BrowserFrameScheduler';
import { type GameServices } from './GameServices';
import { type LevelWorld } from './LevelWorld';

/** O que os testes de ponta a ponta podem ver. Só leitura: para agir, eles usam o teclado. */
export interface GameProbe {
  readonly state: string;
  /** Voltas do laço desde que a página abriu. */
  readonly frames: number;
  readonly player: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly grounded: boolean;
    readonly yaw: number;
  } | null;
}

declare global {
  interface Window {
    /** Só existe com /?teste, em desenvolvimento. Com /?teste=4, desenha um a cada 4 quadros. */
    jungleQuest?: GameProbe;
  }
}

/** Três passos. Uma máquina sem placa de vídeo joga em câmera lenta, mas joga o mesmo jogo. */
const MAX_FRAME_MS = 50;

/** Nenhum quadro vale mais que `MAX_FRAME_MS`: quem testa reage a tempo mesmo a 5 FPS. */
class SteadyFrameScheduler implements FrameScheduler {
  frames = 0;
  private readonly inner = new BrowserFrameScheduler();
  private realMs = 0;
  private gameMs = 0;

  request(callback: (timeMs: number) => void): () => void {
    return this.inner.request((timeMs) => {
      this.frames++;
      this.gameMs += Math.min(timeMs - this.realMs, MAX_FRAME_MS);
      this.realMs = timeMs;
      callback(this.gameMs);
    });
  }
}

/** O relógio do laço, e se este quadro deve ser desenhado: no jogo de verdade, todos são. */
export interface Frames {
  readonly scheduler: FrameScheduler;
  readonly isDrawn: () => boolean;
}

export function createFrames({ state }: GameServices, world: LevelWorld): Frames {
  // `DEV` direto aqui: na versão publicada, o que vem depois some do arquivo final.
  const mode = import.meta.env.DEV
    ? new URLSearchParams(window.location.search).get('teste')
    : null;
  if (!import.meta.env.DEV || mode === null) {
    return { scheduler: new BrowserFrameScheduler(), isDrawn: () => true };
  }
  const interval = Math.max(1, Number(mode));
  const scheduler = new SteadyFrameScheduler();
  window.jungleQuest = {
    get state() {
      return state.current;
    },
    get frames() {
      return scheduler.frames;
    },
    get player() {
      return world.playerForTests;
    },
  };
  return { scheduler, isDrawn: () => scheduler.frames % interval === 0 };
}
