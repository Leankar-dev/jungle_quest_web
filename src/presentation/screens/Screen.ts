import { focusFirst } from '@presentation/navigation/focusFirst';

/** Uma tela inteira: recebe os dados prontos ao ser criada e devolve intenções por funções. */
export abstract class Screen {
  protected abstract readonly element: HTMLElement;

  get root(): HTMLElement {
    return this.element;
  }

  mount(root: HTMLElement): void {
    root.append(this.element);
    focusFirst(this.element);
  }

  unmount(): void {
    this.element.remove();
  }

  /** Botão B do controle ou Esc. Sem ter para onde voltar, não faz nada. */
  back(): void {
    return;
  }
}

/** Uma tela por vez. */
export class ScreenHost {
  private screen: Screen | null = null;

  constructor(private readonly root: HTMLElement) {}

  get current(): Screen | null {
    return this.screen;
  }

  show(screen: Screen): void {
    this.clear();
    this.screen = screen;
    screen.mount(this.root);
  }

  clear(): void {
    this.screen?.unmount();
    this.screen = null;
  }
}
