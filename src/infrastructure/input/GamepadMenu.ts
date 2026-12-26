import { type MenuCommand, type MenuDirection } from '@application/ports/MenuInput';

/** Posições do layout "standard". Start também volta: na pausa, é o botão que a abriu. */
const BUTTONS: readonly (readonly [index: number, command: MenuCommand])[] = [
  [0, 'confirm'],
  [1, 'back'],
  [9, 'back'],
];
const DPAD: readonly (readonly [index: number, direction: MenuDirection])[] = [
  [12, 'up'],
  [13, 'down'],
  [14, 'left'],
  [15, 'right'],
];
/** Bem acima da zona morta: em um menu, um toque leve não deve mudar o foco. */
const STICK_THRESHOLD = 0.6;
/** Segurar a direção repete, como em um teclado. */
const FIRST_REPEAT_MS = 420;
const REPEAT_MS = 140;

/** Transforma o controle em comandos de menu. Chame a cada quadro, com ou sem menu aberto. */
export class GamepadMenu {
  private readonly down = new Set<number>();
  private direction: MenuDirection | null = null;
  private repeatAtMs = 0;
  private wasActive = false;

  constructor(private readonly getGamepads: () => readonly (Gamepad | null)[]) {}

  read(nowMs: number, active: boolean): readonly MenuCommand[] {
    const pad = this.getGamepads().find((candidate) => candidate?.mapping === 'standard') ?? null;
    const commands = [...this.readButtons(pad), ...this.readDirection(pad, nowMs)];
    // O mesmo aperto de Start que abriu a pausa não pode fechá-la.
    const justOpened = active && !this.wasActive;
    this.wasActive = active;
    return active && !justOpened ? commands : [];
  }

  private readButtons(pad: Gamepad | null): readonly MenuCommand[] {
    return BUTTONS.flatMap(([index, command]) => {
      const wasDown = this.down.has(index);
      const isDown = pad?.buttons[index]?.pressed ?? false;
      if (isDown) this.down.add(index);
      else this.down.delete(index);
      return isDown && !wasDown ? [command] : [];
    });
  }

  private readDirection(pad: Gamepad | null, nowMs: number): readonly MenuCommand[] {
    const direction = directionOf(pad);
    const changed = direction !== this.direction;
    this.direction = direction;
    if (!direction || (!changed && nowMs < this.repeatAtMs)) return [];
    this.repeatAtMs = nowMs + (changed ? FIRST_REPEAT_MS : REPEAT_MS);
    return [direction];
  }
}

function directionOf(pad: Gamepad | null): MenuDirection | null {
  if (!pad) return null;
  const pressed = DPAD.find(([index]) => pad.buttons[index]?.pressed);
  if (pressed) return pressed[1];
  const [x = 0, y = 0] = pad.axes;
  if (Math.max(Math.abs(x), Math.abs(y)) < STICK_THRESHOLD) return null;
  if (Math.abs(x) > Math.abs(y)) return x > 0 ? 'right' : 'left';
  return y > 0 ? 'down' : 'up';
}
