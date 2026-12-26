import { h } from '@presentation/components/dom';
import { texts } from '@presentation/i18n/texts';
import { Screen } from './Screen';

export interface LoadingOptions {
  readonly title?: string;
  readonly tip?: string;
}

export class LoadingScreen extends Screen {
  protected readonly element: HTMLElement;
  private readonly bar = h('progress', {
    class: 'loading__bar',
    max: 1,
    'aria-label': texts.loading.title,
  });
  private readonly percent = h('p', { class: 'loading__percent' });

  constructor({ title = texts.loading.title, tip }: LoadingOptions = {}) {
    super();
    this.element = h(
      'main',
      { class: 'screen loading' },
      h('h1', { class: 'heading' }, title),
      this.bar,
      this.percent,
      tip === undefined ? null : h('p', { class: 'loading__tip' }, tip),
    );
    this.setProgress(0);
  }

  /** De 0 a 1. */
  setProgress(fraction: number): void {
    this.bar.value = fraction;
    // Depois do download ainda há preparo na placa de vídeo: 100% parado pareceria travado.
    this.percent.textContent =
      fraction < 1 ? `${String(Math.floor(fraction * 100))}%` : texts.loading.preparing;
  }
}
