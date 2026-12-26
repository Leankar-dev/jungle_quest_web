import { h } from '@presentation/components/dom';
import { createIcon, type IconName } from '@presentation/components/Icon';
import { texts } from '@presentation/i18n/texts';

interface StickPosition {
  readonly x: number;
  readonly y: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly sprinting: boolean;
}

/** O desenho dos controles de toque. Quem lê os dedos é o TouchReader, pelo `data-action`. */
export class TouchControls {
  private readonly knob = h('span', { class: 'touch__knob' });
  private readonly stick = h('div', { class: 'touch__stick', hidden: true }, this.knob);
  private readonly element = h(
    'section',
    { class: 'touch', 'aria-label': texts.touch.label, hidden: true },
    this.stick,
    touchButton('pause', texts.touch.pause),
    touchButton('attack', texts.touch.attack),
    touchButton('jump', texts.touch.jump),
    // Um aviso, e não um bloqueio: há quem jogue com o aparelho preso em pé.
    h('p', { class: 'touch__rotate' }, createIcon('restart'), texts.touch.rotate),
  );

  constructor(root: HTMLElement) {
    root.append(this.element);
  }

  setVisible(visible: boolean): void {
    this.element.hidden = !visible;
  }

  /** O joystick nasce onde o dedo tocou; nulo o esconde. */
  showStick(position: StickPosition | null): void {
    this.stick.hidden = position === null;
    if (!position) return;
    const { x, y, offsetX, offsetY, sprinting } = position;
    this.stick.style.translate = `${String(x)}px ${String(y)}px`;
    this.knob.style.translate = `${String(offsetX)}px ${String(offsetY)}px`;
    this.stick.classList.toggle('is-sprinting', sprinting);
  }
}

function touchButton(action: 'jump' | 'attack' | 'pause', label: string): HTMLButtonElement {
  const icon: IconName = action;
  return h(
    'button',
    {
      type: 'button',
      class: `touch__button touch__button--${action}`,
      'data-action': action,
      'aria-label': label,
    },
    createIcon(icon),
  );
}
