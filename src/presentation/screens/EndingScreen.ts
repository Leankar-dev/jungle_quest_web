import { createButton } from '@presentation/components/Button';
import { h } from '@presentation/components/dom';
import { type EndingFact } from '@presentation/describe';
import { texts } from '@presentation/i18n/texts';
import { OutcomeScreen } from './OutcomeScreen';

export interface EndingOptions {
  readonly facts: readonly EndingFact[];
  readonly onContinue: () => void;
  readonly onCredits: () => void;
}

/** O fim da aventura: a história se fecha, vêm os números e quem fez. */
export class EndingScreen extends OutcomeScreen {
  protected readonly element: HTMLElement;

  constructor(private readonly options: EndingOptions) {
    super();
    const { ending, credits } = texts;
    const { facts, onContinue, onCredits } = options;
    this.element = h(
      'main',
      { class: 'screen screen--over-game' },
      h(
        'section',
        { class: 'panel outcome ending' },
        h('h1', { class: 'heading' }, ending.title),
        h('div', { class: 'ending__story' }, ...ending.story.map((line) => h('p', {}, line))),
        h(
          'section',
          { class: 'ending__part' },
          h('h2', {}, ending.stats),
          h(
            'dl',
            { class: 'ending__facts' },
            ...facts.map(({ name, value }) => h('div', {}, h('dt', {}, name), h('dd', {}, value))),
          ),
        ),
        h(
          'section',
          { class: 'ending__part' },
          h('h2', {}, credits.title),
          h('p', {}, `${credits.author}: ${credits.authorName}`),
          h('p', {}, ending.thanksTo(credits.items.map(({ name }) => name))),
          h('p', {}, ending.thanks),
        ),
        h(
          'div',
          { class: 'actions' },
          createButton({
            label: ending.continue,
            icon: 'play',
            kind: 'primary',
            autofocus: true,
            onClick: onContinue,
          }),
          createButton({ label: ending.fullCredits, onClick: onCredits }),
        ),
      ),
    );
  }

  override back(): void {
    this.options.onContinue();
  }
}
