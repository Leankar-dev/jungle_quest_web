import { createButton } from '@presentation/components/Button';
import { h } from '@presentation/components/dom';
import { texts } from '@presentation/i18n/texts';
import { Screen } from './Screen';

export type ErrorKind = 'startupError' | 'loadError' | 'gameError' | 'graphicsLost' | 'noWebgl';

export interface ErrorScreenOptions {
  readonly kind: ErrorKind;
  /** Texto técnico. A pessoa pode lê-lo inteiro antes de copiar. */
  readonly details: string;
  readonly onRetry: () => void;
  readonly copy: (text: string) => Promise<void>;
}

/** Mensagem para quem joga; o detalhe técnico fica fechado, a um clique de ser copiado. */
export class ErrorScreen extends Screen {
  protected readonly element: HTMLElement;

  constructor({ kind, details, onRetry, copy }: ErrorScreenOptions) {
    super();
    const { title, message, retry } = texts[kind];
    const { errorDetails } = texts;
    const text = h('pre', { tabindex: 0 }, details);
    const box = h(
      'details',
      { class: 'error-details' },
      h('summary', {}, errorDetails.title),
      text,
    );
    const status = h('p', { role: 'status' });
    const copyDetails = async () => {
      try {
        await copy(details);
        status.textContent = errorDetails.copied;
      } catch {
        // Sem permissão para copiar: deixa o texto aberto e marcado, para um Ctrl+C.
        box.open = true;
        window.getSelection()?.selectAllChildren(text);
        status.textContent = errorDetails.selected;
      }
    };
    this.element = h(
      'main',
      { class: 'screen' },
      h('div', { role: 'alert' }, h('h1', { class: 'heading' }, title), h('p', {}, message)),
      createButton({ label: retry, kind: 'primary', autofocus: true, onClick: onRetry }),
      createButton({ label: errorDetails.copy, onClick: () => void copyDetails() }),
      status,
      box,
    );
  }
}
