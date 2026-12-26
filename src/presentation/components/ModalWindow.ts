import { focusFirst } from '@presentation/navigation/focusFirst';
import { texts } from '@presentation/i18n/texts';
import { createButton } from './Button';
import { type Child, h, uniqueId } from './dom';

export interface ModalOptions {
  readonly title: string;
  readonly content: readonly Child[];
  /** Largura maior, com botão de fechar no topo. */
  readonly wide?: boolean;
  /** Fechada pela pessoa: Esc, botão B do controle ou o X. */
  readonly onDismiss?: () => void;
}

/**
 * Janela por cima da tela. O <dialog> do navegador prende o foco dentro dela, bloqueia o que
 * está atrás e devolve o foco a quem a abriu.
 */
export class ModalWindow {
  private readonly dialog: HTMLDialogElement;
  private closedByCode = false;

  constructor({ title, content, wide = false, onDismiss }: ModalOptions) {
    const id = uniqueId('modal-title');
    const heading = h('h2', { class: 'modal__title', id }, title);
    const close = wide
      ? createButton({
          label: texts.modal.close,
          icon: 'close',
          iconOnly: true,
          onClick: () => {
            this.dismiss();
          },
        })
      : null;
    this.dialog = h(
      'dialog',
      { class: `modal${wide ? ' modal--wide' : ''}`, 'aria-labelledby': id },
      h('header', { class: 'modal__header' }, heading, close),
      h('div', { class: 'modal__body' }, ...content),
    );
    this.dialog.addEventListener('close', () => {
      this.dialog.remove();
      if (!this.closedByCode) onDismiss?.();
    });
  }

  get isOpen(): boolean {
    return this.dialog.open;
  }

  get element(): HTMLElement {
    return this.dialog;
  }

  open(root: HTMLElement): void {
    root.append(this.dialog);
    this.dialog.showModal();
    focusFirst(this.dialog);
  }

  /** Como se a pessoa tivesse fechado. */
  dismiss(): void {
    this.dialog.close();
  }

  close(): void {
    this.closedByCode = true;
    this.dialog.close();
  }
}
