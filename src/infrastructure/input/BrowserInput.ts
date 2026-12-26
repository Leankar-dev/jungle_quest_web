import { type InputPort, NO_INTENT, type PlayerIntent } from '@application/ports/InputPort';
import { type KeyBindings } from '@application/settings/KeyBindings';
import { GamepadReader } from './GamepadReader';
import { KeyboardMouse } from './KeyboardMouse';

export type InputDevice = 'keyboard' | 'gamepad';

/** Usa o último dispositivo que a pessoa tocou, sem precisar escolher em um menu. */
export class BrowserInput implements InputPort {
  private readonly keyboard: KeyboardMouse;
  private readonly gamepad = new GamepadReader(() => navigator.getGamepads());
  private enabled = false;
  private active: InputDevice = 'keyboard';

  constructor(
    canvas: HTMLCanvasElement,
    keys: () => KeyBindings,
    private readonly onDeviceChange: (device: InputDevice) => void = () => undefined,
  ) {
    this.keyboard = new KeyboardMouse(canvas, keys);
  }

  read(deltaSeconds: number): PlayerIntent {
    // Lê os dois sempre: o que estiver parado não pode guardar um toque antigo para depois.
    const keyboard = this.keyboard.read();
    const gamepad = this.gamepad.read(deltaSeconds);
    if (gamepad.used) this.switchTo('gamepad');
    else if (keyboard.used) this.switchTo('keyboard');
    if (!this.enabled) return NO_INTENT;
    return this.active === 'gamepad' ? gamepad.intent : keyboard.intent;
  }

  get device(): InputDevice {
    return this.active;
  }

  /** Com um menu aberto, cliques e teclas são dele, e não do jogo. */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.keyboard.setEnabled(enabled);
    if (enabled) this.gamepad.muteHeldButtons();
  }

  captureMouse(): void {
    this.keyboard.capture();
  }

  freeMouse(): void {
    this.keyboard.free();
  }

  dispose(): void {
    this.keyboard.dispose();
  }

  private switchTo(device: InputDevice): void {
    if (device === this.active) return;
    this.active = device;
    this.onDeviceChange(device);
  }
}
