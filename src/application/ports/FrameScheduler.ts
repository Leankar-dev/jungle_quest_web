/** Quem avisa que é hora de um novo quadro. No navegador, o requestAnimationFrame. */
export interface FrameScheduler {
  /** Pede um único quadro. Devolve a função que cancela o pedido. */
  request(callback: (timeMs: number) => void): () => void;
}
