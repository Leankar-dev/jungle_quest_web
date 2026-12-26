import { type ModalOptions } from '@presentation/components/ModalWindow';
import { createButton } from '@presentation/components/Button';
import { h } from '@presentation/components/dom';
import { texts } from '@presentation/i18n/texts';

export interface PauseOptions {
  /** Objetivo, fragmentos e tempo: o que o HUD escondeu. */
  readonly situation: readonly string[];
  readonly onResume: () => void;
  readonly onRestart: () => void;
  readonly onOptions: () => void;
  readonly onLeave: () => void;
}

export function pauseWindow(options: PauseOptions): ModalOptions {
  const { situation, onResume, onRestart, onOptions, onLeave } = options;
  const { pause } = texts;
  return {
    title: pause.title,
    onDismiss: onResume,
    content: [
      h('ul', { class: 'situation' }, ...situation.map((line) => h('li', {}, line))),
      h(
        'div',
        { class: 'actions actions--stacked' },
        createButton({
          label: pause.resume,
          icon: 'play',
          kind: 'primary',
          autofocus: true,
          onClick: onResume,
        }),
        createButton({ label: pause.restart, icon: 'restart', onClick: onRestart }),
        createButton({ label: pause.options, icon: 'settings', onClick: onOptions }),
        createButton({ label: pause.leave, icon: 'map', onClick: onLeave }),
      ),
    ],
  };
}
