import { type AssetUrl } from '@presentation/AssetUrl';
import { createButton } from '@presentation/components/Button';
import { h } from '@presentation/components/dom';
import { texts } from '@presentation/i18n/texts';
import { focusFirst } from '@presentation/navigation/focusFirst';
import { Screen } from './Screen';

export interface TitleMenu {
  readonly hasProgress: boolean;
  readonly onPlay: () => void;
  readonly onAchievements: () => void;
  readonly onOptions: () => void;
  readonly onCredits: () => void;
}

/** Aparece antes de qualquer coisa pesada: só o logo e o CSS. O menu entra logo em seguida. */
export class TitleScreen extends Screen {
  protected readonly element: HTMLElement;
  private readonly logo: HTMLImageElement;

  constructor(assetUrl: AssetUrl) {
    super();
    // Dimensões reais do arquivo: o navegador reserva o espaço e a tela não "pula" ao carregar.
    this.logo = h('img', {
      class: 'title__logo',
      src: assetUrl('ui/logo.webp'),
      alt: texts.title.logoAlt,
      width: 1200,
      height: 480,
    });
    this.element = h(
      'main',
      { class: 'screen title' },
      h('h1', { class: 'title__heading' }, this.logo),
      h('p', { class: 'title__tagline' }, texts.title.tagline),
    );
  }

  /** Rejeita se a imagem falhar. */
  whenLogoReady(): Promise<void> {
    return this.logo.decode();
  }

  showMenu({ hasProgress, onPlay, onAchievements, onOptions, onCredits }: TitleMenu): void {
    const { title } = texts;
    this.element.append(
      h(
        'nav',
        { class: 'title__menu' },
        createButton({
          label: hasProgress ? title.continue : title.start,
          icon: 'play',
          kind: 'primary',
          autofocus: true,
          onClick: onPlay,
        }),
        createButton({ label: title.achievements, icon: 'achievements', onClick: onAchievements }),
        createButton({ label: title.options, icon: 'settings', onClick: onOptions }),
        createButton({ label: title.credits, onClick: onCredits }),
      ),
    );
    focusFirst(this.element);
  }
}
