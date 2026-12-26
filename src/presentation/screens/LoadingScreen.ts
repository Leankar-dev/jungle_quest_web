import { ptBR } from '@presentation/i18n/pt-BR';

export class LoadingScreen {
  private readonly bar = document.createElement('progress');
  private readonly percent = document.createElement('p');

  constructor(root: HTMLElement) {
    const title = document.createElement('p');
    title.className = 'loading__title';
    title.textContent = ptBR.loading.title;

    this.bar.className = 'loading__bar';
    this.bar.max = 1;
    this.bar.setAttribute('aria-label', ptBR.loading.title);

    const screen = document.createElement('div');
    screen.className = 'screen overlay';
    screen.append(title, this.bar, this.percent);
    root.replaceChildren(screen);
    this.setProgress(0);
  }

  /** De 0 a 1. */
  setProgress(fraction: number): void {
    this.bar.value = fraction;
    // Depois do download ainda há preparo na placa de vídeo: 100% parado pareceria travado.
    this.percent.textContent =
      fraction < 1 ? `${String(Math.floor(fraction * 100))}%` : ptBR.loading.preparing;
  }
}
