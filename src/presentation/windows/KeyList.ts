import {
  DEFAULT_KEYS,
  isBindable,
  KEY_ACTIONS,
  type KeyAction,
  type KeyBindings,
  rebind,
} from '@application/settings/KeyBindings';
import { createButton } from '@presentation/components/Button';
import { h } from '@presentation/components/dom';
import { describeKey } from '@presentation/describe';
import { texts } from '@presentation/i18n/texts';

/** Uma linha por ação. Clique na tecla e aperte a nova; Esc cancela. */
export class KeyList {
  readonly element: HTMLElement;
  private readonly buttons = new Map<KeyAction, HTMLButtonElement>();
  private readonly status = h('p', { class: 'keys__status', role: 'status' });

  constructor(
    private keys: KeyBindings,
    private readonly onChange: (keys: KeyBindings) => void,
  ) {
    const { options } = texts;
    this.element = h(
      'div',
      { class: 'keys' },
      h('p', {}, options.keysHint),
      ...KEY_ACTIONS.map((action) =>
        h(
          'div',
          { class: 'field field--row' },
          h('span', {}, options.actions[action]),
          this.createKeyButton(action),
        ),
      ),
      this.status,
      createButton({
        label: options.resetKeys,
        icon: 'restart',
        onClick: () => {
          this.apply(DEFAULT_KEYS);
        },
      }),
    );
    this.showKeys();
  }

  private createKeyButton(action: KeyAction): HTMLButtonElement {
    const button = createButton({
      label: '',
      onClick: () => {
        this.capture(action, button);
      },
    });
    button.classList.add('key');
    this.buttons.set(action, button);
    return button;
  }

  private capture(action: KeyAction, button: HTMLButtonElement): void {
    const { options } = texts;
    const waiting = new AbortController();
    const stop = () => {
      waiting.abort();
      button.classList.remove('is-waiting');
      this.showKeys();
    };
    button.textContent = options.pressKey;
    button.classList.add('is-waiting');
    this.status.textContent = '';
    button.addEventListener(
      'keydown',
      (event) => {
        // Aqui toda tecla é resposta: Tab não sai, Espaço não clica e Esc não fecha a janela.
        event.preventDefault();
        event.stopPropagation();
        if (event.repeat) return;
        if (event.code === 'Escape') {
          stop();
          return;
        }
        if (!isBindable(event.code)) {
          this.status.textContent = options.keyTaken;
          return;
        }
        this.apply(rebind(this.keys, action, event.code));
        this.status.textContent = options.keyChanged(
          options.actions[action],
          describeKey(event.code),
        );
        stop();
      },
      { signal: waiting.signal },
    );
    // Soltar o Espaço "clicaria" no botão e recomeçaria a captura.
    button.addEventListener(
      'keyup',
      (event) => {
        event.preventDefault();
      },
      { once: true },
    );
    button.addEventListener('blur', stop, { signal: waiting.signal });
  }

  private apply(keys: KeyBindings): void {
    this.keys = keys;
    this.onChange(keys);
    this.showKeys();
  }

  private showKeys(): void {
    for (const [action, button] of this.buttons) {
      const key = describeKey(this.keys[action]);
      button.textContent = key;
      button.setAttribute(
        'aria-label',
        texts.options.changeKey(texts.options.actions[action], key),
      );
    }
  }
}
