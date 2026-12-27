import { FIXED_KEYS, type KeyAction, type KeyBindings } from '@application/settings/KeyBindings';
import { approach } from '@application/systems/player/smoothing';
import { type DeviceReading } from './DeviceReading';
import { HeldButtons } from './HeldButtons';

const RADIANS_PER_PIXEL = 0.0024;
/** Pelas teclas: meia volta em um segundo e meio, e um instante para pegar velocidade. */
const KEY_LOOK_SPEED = 2.2;
const KEY_LOOK_ACCELERATION = 14;
/** Ao soltar o mouse com Esc, alguns navegadores avisam duas vezes: pela tecla e pelo mouse. */
const SAME_ESCAPE_MS = 300;
/** Alguns navegadores entregam um salto enorme ao capturar o mouse. */
const MAX_PIXELS_PER_EVENT = 300;

export class KeyboardMouse {
  private readonly buttons = new HeldButtons();
  private readonly listeners = new AbortController();
  private lookX = 0;
  private lookY = 0;
  /** Giro atual pelas teclas, em radianos por segundo. */
  private keyLook = 0;
  private used = false;
  /** Quem soltou o mouse fomos nós, e não a pessoa com Esc. */
  private freeing = false;
  private lastEscapeMs = -Infinity;

  private enabled = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly keys: () => KeyBindings,
  ) {
    const { signal } = this.listeners;
    window.addEventListener('keydown', this.handleKeyDown, { signal });
    window.addEventListener('keyup', this.handleKeyUp, { signal });
    window.addEventListener('mouseup', this.handleMouseUp, { signal });
    window.addEventListener('blur', this.release, { signal });
    document.addEventListener('visibilitychange', this.release, { signal });
    document.addEventListener('mousemove', this.handleMouseMove, { signal });
    document.addEventListener('pointerlockchange', this.handleLockChange, { signal });
    canvas.addEventListener('mousedown', this.handleMouseDown, { signal });
  }

  read(deltaSeconds: number): DeviceReading {
    const { buttons } = this;
    const pressed = (action: KeyAction) =>
      this.codesOf(action).some((code) => buttons.isDown(code));
    const x = Number(pressed('right')) - Number(pressed('left'));
    const y = Number(pressed('forward')) - Number(pressed('back'));
    const turn = Number(pressed('lookRight')) - Number(pressed('lookLeft'));
    this.keyLook = approach(
      this.keyLook,
      turn * KEY_LOOK_SPEED,
      KEY_LOOK_ACCELERATION * deltaSeconds,
    );
    // Na diagonal, dois eixos cheios dariam 1,41: andaria mais rápido.
    const length = Math.max(1, Math.hypot(x, y));
    const reading: DeviceReading = {
      used: this.used,
      intent: {
        move: { x: x / length, y: y / length },
        look: { x: this.lookX + this.keyLook * deltaSeconds, y: this.lookY },
        jump: pressed('jump'),
        attack: pressed('attack'),
        sprint: pressed('sprint'),
        pause: this.codesOf('pause').some((code) => buttons.wasPressed(code)),
      },
    };
    buttons.endRead();
    this.lookX = this.lookY = 0;
    this.used = false;
    return reading;
  }

  /** Desligado, não ouve nada e devolve as teclas à página. Ao ligar, começa do zero. */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.release();
  }

  /** Prende o mouse para a câmera. */
  capture(): void {
    // O navegador só prende o mouse após um clique, e recusa logo depois de um Esc.
    // Recusado, o jogo segue pelo teclado, e o próximo clique tenta de novo.
    Promise.resolve(this.canvas.requestPointerLock()).catch(() => undefined);
  }

  /** Devolve o cursor para usar um menu. */
  free(): void {
    if (!this.isLocked) return;
    this.freeing = true;
    document.exitPointerLock();
  }

  dispose(): void {
    this.listeners.abort();
    if (this.isLocked) document.exitPointerLock();
  }

  private codesOf(action: KeyAction): readonly string[] {
    return [this.keys()[action], ...FIXED_KEYS[action]];
  }

  private isKnown(code: string): boolean {
    return [this.keys(), FIXED_KEYS].some((keys) => Object.values(keys).flat().includes(code));
  }

  private get isLocked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.enabled || !this.isKnown(event.code)) return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    // Em um botão ou campo na tela, a tecla é dele.
    if (event.target instanceof Element && event.target.closest('button, input, select')) return;
    // Espaço e setas rolariam a página.
    event.preventDefault();
    if (event.repeat) return;
    if (event.code === 'Escape') this.lastEscapeMs = event.timeStamp;
    this.buttons.press(event.code);
    this.used = true;
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.buttons.release(event.code);
  };

  private readonly handleMouseDown = (event: MouseEvent): void => {
    if (event.button !== 0 || !this.enabled) return;
    this.used = true;
    if (this.isLocked) {
      this.buttons.press('MouseLeft');
      return;
    }
    this.capture();
  };

  private readonly handleMouseUp = (event: MouseEvent): void => {
    if (event.button === 0) this.buttons.release('MouseLeft');
  };

  private readonly handleMouseMove = (event: MouseEvent): void => {
    if (!this.isLocked) return;
    const clamp = (pixels: number) =>
      Math.min(MAX_PIXELS_PER_EVENT, Math.max(-MAX_PIXELS_PER_EVENT, pixels));
    this.lookX += clamp(event.movementX) * RADIANS_PER_PIXEL;
    this.lookY -= clamp(event.movementY) * RADIANS_PER_PIXEL;
    this.used = true;
  };

  private readonly handleLockChange = (event: Event): void => {
    if (this.isLocked) return;
    // Com o mouse preso, o navegador fica com o Esc: soltar o mouse é o aviso que chega.
    const alreadyTold = event.timeStamp - this.lastEscapeMs < SAME_ESCAPE_MS;
    const wasFreed = this.freeing;
    this.freeing = false;
    if (alreadyTold || wasFreed || !this.enabled) return;
    this.release();
    if (document.hasFocus()) this.buttons.tap('Escape');
  };

  /** Fora da janela, o "soltar" da tecla não chega: o explorador andaria sozinho. */
  private readonly release = (): void => {
    this.buttons.clear();
    this.lookX = this.lookY = this.keyLook = 0;
  };
}
