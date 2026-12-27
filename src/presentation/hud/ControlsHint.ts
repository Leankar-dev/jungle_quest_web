import { type KeyBindings } from '@application/settings/KeyBindings';
import { h } from '@presentation/components/dom';
import { describeKey } from '@presentation/describe';
import { texts } from '@presentation/i18n/texts';

/** Os controles, no rodapé, enquanto a pessoa começa a primeira tentativa. */
export class ControlsHint {
  private readonly element = h('p', { class: 'hint', hidden: true });

  constructor(root: HTMLElement) {
    root.append(this.element);
  }

  show(device: 'keyboard' | 'gamepad' | 'touch', keys: KeyBindings): void {
    this.element.textContent =
      device === 'keyboard' ? describeKeyboard(keys) : texts.controls[device];
  }

  setVisible(visible: boolean): void {
    this.element.hidden = !visible;
  }
}

export function describeKeyboard({ forward, left, back, right, ...others }: KeyBindings): string {
  const names = [forward, left, back, right].map((code) => describeKey(code));
  return texts.controls.keyboard({
    // "WASD" se lê melhor junto; nomes longos precisam de separação.
    move: names.join(names.every((name) => name.length === 1) ? '' : ' '),
    look: `${describeKey(others.lookLeft)}/${describeKey(others.lookRight)}`,
    jump: describeKey(others.jump),
    attack: describeKey(others.attack),
    sprint: describeKey(others.sprint),
    pause: describeKey(others.pause),
  });
}
