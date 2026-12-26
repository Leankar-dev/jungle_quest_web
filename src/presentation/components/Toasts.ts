import { type AchievementId } from '@domain/achievements/AchievementId';
import { type AssetUrl } from '@presentation/AssetUrl';
import { texts } from '@presentation/i18n/texts';
import { h } from './dom';

const VISIBLE_MS = 4000;
const GAP_MS = 350;

/** Avisos de conquista em fila: um por vez, no canto, sem pedir clique. */
export class Toasts {
  private readonly queue: AchievementId[] = [];
  /** Já existe na página antes da mensagem: é assim que o leitor de tela percebe a mudança. */
  private readonly region = h('div', { class: 'toasts', role: 'status' });
  private isBusy = false;

  constructor(
    root: HTMLElement,
    private readonly assetUrl: AssetUrl,
  ) {
    root.append(this.region);
  }

  showAchievement(id: AchievementId): void {
    this.queue.push(id);
    if (!this.isBusy) this.showNext();
  }

  private showNext(): void {
    const id = this.queue.shift();
    this.isBusy = id !== undefined;
    if (id === undefined) return;
    this.region.replaceChildren(
      h(
        'div',
        { class: 'toast' },
        h('img', { src: this.assetUrl(`ui/achievements/${id}.svg`), alt: '' }),
        h(
          'p',
          {},
          h('span', {}, texts.achievements.unlocked),
          h('strong', {}, texts.achievements.names[id]),
        ),
      ),
    );
    setTimeout(() => {
      this.region.replaceChildren();
      setTimeout(() => {
        this.showNext();
      }, GAP_MS);
    }, VISIBLE_MS);
  }
}
