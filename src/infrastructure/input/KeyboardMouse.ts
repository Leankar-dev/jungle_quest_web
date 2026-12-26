import { type DeviceReading } from './DeviceReading';
import { HeldButtons } from './HeldButtons';

const KEYS = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  jump: ['Space'],
  attack: ['KeyJ', 'MouseLeft'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  pause: ['KeyP', 'Escape'],
} as const;
const KNOWN = new Set<string>(Object.values(KEYS).flat());

const RADIANS_PER_PIXEL = 0.0024;
/** Ao soltar o mouse com Esc, alguns navegadores avisam duas vezes: pela tecla e pelo mouse. */
const SAME_ESCAPE_MS = 300;
/** Alguns navegadores entregam um salto enorme ao capturar o mouse. */
const MAX_PIXELS_PER_EVENT = 300;

export class KeyboardMouse {
  private readonly buttons = new HeldButtons();
  private readonly listeners = new AbortController();
  private lookX = 0;
  private lookY = 0;
  private used = false;
  /** Quem soltou o mouse fomos nós, e não a pessoa com Esc. */
  private freeing = false;
  private lastEscapeMs = -Infinity;

  constructor(private readonly canvas: HTMLCanvasElement) {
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

  read(): DeviceReading {
    const { buttons } = this;
    const pressed = (names: readonly string[]) => names.some((name) => buttons.isDown(name));
    const x = Number(pressed(KEYS.right)) - Number(pressed(KEYS.left));
    const y = Number(pressed(KEYS.forward)) - Number(pressed(KEYS.back));
    // Na diagonal, dois eixos cheios dariam 1,41: andaria mais rápido.
    const length = Math.max(1, Math.hypot(x, y));
    const reading: DeviceReading = {
      used: this.used,
      intent: {
        move: { x: x / length, y: y / length },
        look: { x: this.lookX, y: this.lookY },
        jump: pressed(KEYS.jump),
        attack: pressed(KEYS.attack),
        sprint: pressed(KEYS.sprint),
        pause: KEYS.pause.some((name) => buttons.wasPressed(name)),
      },
    };
    buttons.endRead();
    this.lookX = this.lookY = 0;
    this.used = false;
    return reading;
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

  private get isLocked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!KNOWN.has(event.code) || event.ctrlKey || event.altKey || event.metaKey) return;
    // Em um botão ou campo do menu, a tecla é dele.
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
    if (event.button !== 0) return;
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
    if (alreadyTold || wasFreed) return;
    this.release();
    if (document.hasFocus()) this.buttons.tap('Escape');
  };

  /** Fora da janela, o "soltar" da tecla não chega: o explorador andaria sozinho. */
  private readonly release = (): void => {
    this.buttons.clear();
    this.lookX = this.lookY = 0;
  };
}
