import { type InputPort, NO_INTENT, type PlayerIntent } from '@application/ports/InputPort';
import { type KeyBindings } from '@application/settings/KeyBindings';
import { GamepadReader } from './GamepadReader';
import { readGamepads } from './readGamepads';
import { KeyboardMouse } from './KeyboardMouse';
import { type TouchReader } from './TouchReader';

export type InputDevice = 'keyboard' | 'gamepad' | 'touch';

/** Usa o último dispositivo que a pessoa tocou, sem precisar escolher em um menu. */
export class BrowserInput implements InputPort {
  private readonly keyboard: KeyboardMouse;
  private readonly gamepad = new GamepadReader(() => readGamepads());
  private enabled = false;
  private active: InputDevice;

  constructor(
    canvas: HTMLCanvasElement,
    keys: () => KeyBindings,
    private readonly touch: TouchReader,
    private readonly onDeviceChange: (device: InputDevice) => void = () => undefined,
  ) {
    // Quem só tem o dedo precisa ver os controles antes do primeiro toque.
    this.active = window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard';
    this.keyboard = new KeyboardMouse(canvas, keys);
  }

  read(deltaSeconds: number): PlayerIntent {
    // Lê todos sempre: o que estiver parado não pode guardar um toque antigo para depois.
    const keyboard = this.keyboard.read(deltaSeconds);
    const gamepad = this.gamepad.read(deltaSeconds);
    const touch = this.touch.read();
    if (touch.used) this.switchTo('touch');
    else if (gamepad.used) this.switchTo('gamepad');
    else if (keyboard.used) this.switchTo('keyboard');
    if (!this.enabled) return NO_INTENT;
    return { keyboard, gamepad, touch }[this.active].intent;
  }

  get device(): InputDevice {
    return this.active;
  }

  /** Com um menu aberto, cliques e teclas são dele, e não do jogo. */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.keyboard.setEnabled(enabled);
    this.touch.setEnabled(enabled);
    if (enabled) this.gamepad.muteHeldButtons();
  }

  captureMouse(): void {
    if (this.active !== 'touch') this.keyboard.capture();
  }

  freeMouse(): void {
    this.keyboard.free();
  }

  dispose(): void {
    this.keyboard.dispose();
    this.touch.dispose();
  }

  private switchTo(device: InputDevice): void {
    if (device === this.active) return;
    this.active = device;
    this.onDeviceChange(device);
  }
}
