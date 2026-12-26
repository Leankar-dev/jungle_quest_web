import { ModalWindow, type ModalOptions } from './ModalWindow';

/** As janelas abertas, da mais antiga para a mais nova: Opções pode abrir sobre a Pausa. */
export class ModalStack {
  private windows: readonly ModalWindow[] = [];

  constructor(private readonly root: HTMLElement) {}

  get top(): ModalWindow | null {
    this.windows = this.windows.filter((window) => window.isOpen);
    return this.windows.at(-1) ?? null;
  }

  open(options: ModalOptions): ModalWindow {
    const window = new ModalWindow(options);
    window.open(this.root);
    this.windows = [...this.windows, window];
    return window;
  }

  closeAll(): void {
    // De cima para baixo: cada uma devolve o foco à anterior.
    for (const window of this.windows.toReversed()) if (window.isOpen) window.close();
    this.windows = [];
  }
}
