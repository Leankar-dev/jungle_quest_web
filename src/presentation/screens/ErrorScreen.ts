import { createButton } from '@presentation/components/Button';
import { h } from '@presentation/components/dom';
import { texts } from '@presentation/i18n/texts';
import { Screen } from './Screen';

/** Mensagem para quem joga. O detalhe técnico fica no console, a cargo de quem chama. */
export class ErrorScreen extends Screen {
  protected readonly element: HTMLElement;

  constructor(kind: 'startupError' | 'loadError', onRetry: () => void) {
    super();
    const { title, message, retry } = texts[kind];
    this.element = h(
      'main',
      { class: 'screen', role: 'alert' },
      h('h1', { class: 'heading' }, title),
      h('p', {}, message),
      createButton({ label: retry, kind: 'primary', autofocus: true, onClick: onRetry }),
    );
  }
}
