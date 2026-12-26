import { type LevelFailure } from '@application/events/GameEvent';
import { createButton } from '@presentation/components/Button';
import { h } from '@presentation/components/dom';
import { texts } from '@presentation/i18n/texts';
import { OutcomeScreen } from './OutcomeScreen';

export interface GameOverOptions {
  readonly reason: LevelFailure;
  readonly onRetry: () => void;
  readonly onMap: () => void;
}

export class GameOverScreen extends OutcomeScreen {
  protected readonly element: HTMLElement;

  constructor(private readonly options: GameOverOptions) {
    super();
    const { gameOver } = texts;
    this.element = h(
      'main',
      { class: 'screen screen--over-game' },
      h(
        'section',
        { class: 'panel outcome' },
        h('h1', { class: 'heading' }, gameOver.title),
        h('p', {}, gameOver[options.reason]),
        h('p', {}, gameOver.advice),
        h(
          'div',
          { class: 'actions' },
          createButton({
            label: gameOver.retry,
            icon: 'restart',
            kind: 'primary',
            autofocus: true,
            onClick: options.onRetry,
          }),
          createButton({ label: gameOver.map, icon: 'map', onClick: options.onMap }),
        ),
      ),
    );
  }

  override back(): void {
    this.options.onMap();
  }
}
