import { type AssetUrl } from '@presentation/AssetUrl';
import { createButton } from '@presentation/components/Button';
import { h } from '@presentation/components/dom';
import { createStarList } from '@presentation/components/StarList';
import { type StarLine } from '@presentation/describe';
import { texts } from '@presentation/i18n/texts';
import { OutcomeScreen } from './OutcomeScreen';

export interface ResultOptions {
  readonly assetUrl: AssetUrl;
  readonly levelName: string;
  readonly stars: readonly StarLine[];
  /** Nulo quando não há próxima fase aberta. */
  readonly onNext: (() => void) | null;
  readonly onAgain: () => void;
  readonly onMap: () => void;
}

/** As estrelas entram uma a uma por CSS: com "menos movimento", aparecem todas de uma vez. */
export class ResultScreen extends OutcomeScreen {
  protected readonly element: HTMLElement;

  constructor(private readonly options: ResultOptions) {
    super();
    const { assetUrl, levelName, stars, onNext, onAgain, onMap } = options;
    const { result } = texts;
    const list = createStarList(assetUrl, stars);
    list.classList.add('star-list--reveal');
    this.element = h(
      'main',
      { class: 'screen screen--over-game' },
      h(
        'section',
        { class: 'panel outcome' },
        h('p', { class: 'outcome__level' }, levelName),
        h('h1', { class: 'heading' }, result.title),
        list,
        h(
          'div',
          { class: 'actions' },
          onNext
            ? createButton({
                label: result.next,
                icon: 'play',
                kind: 'primary',
                autofocus: true,
                onClick: onNext,
              })
            : null,
          createButton({ label: result.again, icon: 'restart', onClick: onAgain }),
          createButton({
            label: result.map,
            icon: 'map',
            kind: onNext ? 'quiet' : 'primary',
            autofocus: !onNext,
            onClick: onMap,
          }),
        ),
      ),
    );
  }

  override back(): void {
    this.options.onMap();
  }
}
