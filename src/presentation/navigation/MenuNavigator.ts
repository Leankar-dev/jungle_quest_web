import { type MenuCommand, type MenuDirection } from '@application/ports/MenuInput';
import { focusableIn, focusFirst } from './focusFirst';
import { pickNeighbor } from './pickNeighbor';

const ARROWS: Readonly<Record<string, MenuDirection>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

export interface MenuTarget {
  readonly root: HTMLElement;
  readonly back: () => void;
}

/** Leva setas e controle até os botões da tela aberta. Tab e Enter já são do navegador. */
export class MenuNavigator {
  /** `target` diz qual tela está na frente; nulo durante a partida. */
  constructor(private readonly target: () => MenuTarget | null) {
    window.addEventListener('keydown', (event) => {
      this.handleKey(event);
    });
    window.addEventListener('pointerdown', () => {
      // O contorno forte é para quem navega sem mouse.
      delete document.documentElement.dataset.navigation;
    });
  }

  get isActive(): boolean {
    return this.target() !== null;
  }

  run(command: MenuCommand): void {
    const target = this.target();
    if (!target) return;
    // Após um clique, o navegador não mostraria o contorno do foco movido pelo controle.
    document.documentElement.dataset.navigation = 'directional';
    const focused = focusedIn(target.root);
    if (command === 'back') target.back();
    else if (!focused) focusFirst(target.root);
    else if (command === 'confirm') focused.click();
    else if (!adjust(focused, command)) this.move(target.root, focused, command);
  }

  private move(root: HTMLElement, focused: HTMLElement, direction: MenuDirection): void {
    const others = focusableIn(root).filter((element) => element !== focused);
    const boxes = others.map((element) => boxOf(element));
    const next = pickNeighbor(boxOf(focused), boxes, direction);
    if (next === null) return;
    others[next]?.focus();
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      const target = this.target();
      // Em uma janela, o navegador já trata o Esc.
      if (target && !(target.root instanceof HTMLDialogElement)) target.back();
      return;
    }
    const direction = ARROWS[event.key];
    if (!direction || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    if (!this.isActive) return;
    const { target } = event;
    // Esquerda e direita já mudam o valor de uma barra ou de uma escolha.
    const isSideways = direction === 'left' || direction === 'right';
    if (isSideways && target instanceof HTMLInputElement && target.type !== 'checkbox') return;
    event.preventDefault();
    this.run(direction);
  }
}

function focusedIn(root: HTMLElement): HTMLElement | null {
  const { activeElement } = document;
  return activeElement instanceof HTMLElement &&
    activeElement !== root &&
    root.contains(activeElement)
    ? activeElement
    : null;
}

/** Um grupo de escolhas ocupa a linha toda: medido só pela marcada, seria pulado por quem desce. */
const boxOf = (element: HTMLElement): DOMRect =>
  (element.closest('fieldset') ?? element.closest('label') ?? element).getBoundingClientRect();

/** Pelo controle, muda uma barra ou uma escolha. Devolve se havia o que mudar. */
function adjust(element: HTMLElement, direction: MenuDirection): boolean {
  if (direction === 'up' || direction === 'down') return false;
  if (!(element instanceof HTMLInputElement)) return false;
  const step = direction === 'right' ? 1 : -1;
  if (element.type === 'range') {
    if (step > 0) element.stepUp();
    else element.stepDown();
    element.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }
  if (element.type !== 'radio') return false;
  const group = [
    ...(element.closest('fieldset')?.querySelectorAll<HTMLInputElement>('input[type=radio]') ?? []),
  ];
  const next = group[group.indexOf(element) + step];
  next?.click();
  next?.focus();
  return true;
}
