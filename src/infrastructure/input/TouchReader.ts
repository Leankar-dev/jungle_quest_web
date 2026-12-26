import { type DeviceReading } from './DeviceReading';
import { applyDeadZone } from './deadZone';
import { HeldButtons } from './HeldButtons';

export type TouchAction = 'jump' | 'attack' | 'pause';

export interface StickView {
  /** Onde o dedo tocou, em pixels da tela. */
  readonly x: number;
  readonly y: number;
  /** Quanto o dedo se afastou, já limitado ao aro. */
  readonly offsetX: number;
  readonly offsetY: number;
  readonly sprinting: boolean;
}

/** Do centro do joystick até o aro. */
export const STICK_RADIUS = 56;
/** Com três quartos do curso já se corre; empurrar até o aro dispara. */
const FULL_RUN = 0.75;
const SPRINT_FROM = 0.95;
/** Um polegar atravessa menos tela que um mouse atravessa mesa. */
const RADIANS_PER_PIXEL = 0.006;

/**
 * Cada dedo tem um papel, decidido onde ele toca: botão, joystick (esquerda) ou câmera (direita).
 * O papel dura até o dedo sair da tela, mesmo que ele atravesse para o outro lado.
 */
export class TouchReader {
  private readonly listeners = new AbortController();
  private readonly buttons = new HeldButtons();
  /** Dedo e botão que ele aperta. */
  private readonly pressing = new Map<number, HTMLElement>();
  private stick: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  private look: { id: number; x: number; y: number } | null = null;
  private lookX = 0;
  private lookY = 0;
  private used = false;
  private enabled = false;

  constructor(
    surface: HTMLElement,
    private readonly onStick: (stick: StickView | null) => void,
  ) {
    const { signal } = this.listeners;
    surface.addEventListener('pointerdown', this.handleDown, { signal });
    window.addEventListener('pointermove', this.handleMove, { signal });
    window.addEventListener('pointerup', this.handleUp, { signal });
    window.addEventListener('pointercancel', this.handleUp, { signal });
    window.addEventListener('blur', this.release, { signal });
    // Sem isto, o navegador ainda imitaria um mouse: cada toque prenderia o cursor.
    surface.addEventListener('touchstart', this.preventMouse, { signal, passive: false });
    surface.addEventListener('contextmenu', this.preventMouse, { signal });
    // Leitor de tela e teclado acionam o botão sem tocar nele.
    surface.addEventListener('click', this.handleClick, { signal });
  }

  read(): DeviceReading {
    const { buttons, stick } = this;
    const reach = STICK_RADIUS * FULL_RUN;
    const pull = applyDeadZone((stick?.dx ?? 0) / reach, (stick?.dy ?? 0) / reach);
    const reading: DeviceReading = {
      used: this.used || stick !== null,
      intent: {
        move: { x: pull.x, y: -pull.y || 0 },
        look: { x: this.lookX, y: this.lookY },
        jump: buttons.isDown('jump'),
        attack: buttons.isDown('attack'),
        sprint: this.isSprinting,
        pause: buttons.wasPressed('pause'),
      },
    };
    buttons.endRead();
    this.lookX = this.lookY = 0;
    this.used = false;
    return reading;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.release();
  }

  dispose(): void {
    this.listeners.abort();
    this.release();
  }

  private get isSprinting(): boolean {
    const { stick } = this;
    return stick !== null && Math.hypot(stick.dx, stick.dy) >= STICK_RADIUS * SPRINT_FROM;
  }

  private readonly handleDown = (event: PointerEvent): void => {
    if (!this.enabled || event.pointerType === 'mouse') return;
    const { pointerId: id, clientX: x, clientY: y } = event;
    this.used = true;
    const button = buttonAt(event);
    if (button) {
      this.pressing.set(id, button.element);
      this.buttons.press(button.action);
      button.element.classList.add('is-pressed');
    } else if (x < window.innerWidth / 2) {
      if (this.stick) return;
      this.stick = { id, x, y, dx: 0, dy: 0 };
      this.showStick();
    } else {
      this.look ??= { id, x, y };
    }
  };

  private readonly handleMove = (event: PointerEvent): void => {
    const { pointerId: id, clientX: x, clientY: y } = event;
    const { stick, look } = this;
    if (stick?.id === id) {
      stick.dx = x - stick.x;
      stick.dy = y - stick.y;
      this.showStick();
    } else if (look?.id === id) {
      this.lookX += (x - look.x) * RADIANS_PER_PIXEL;
      this.lookY -= (y - look.y) * RADIANS_PER_PIXEL;
      look.x = x;
      look.y = y;
      this.used = true;
    }
  };

  private readonly handleUp = ({ pointerId: id }: PointerEvent): void => {
    if (this.stick?.id === id) {
      this.stick = null;
      this.onStick(null);
    }
    if (this.look?.id === id) this.look = null;
    const element = this.pressing.get(id);
    if (!element) return;
    this.pressing.delete(id);
    // Dois dedos no mesmo botão: só solta quando o último sai.
    if ([...this.pressing.values()].includes(element)) return;
    element.classList.remove('is-pressed');
    if (element.dataset.action) this.buttons.release(element.dataset.action);
  };

  private readonly handleClick = (event: MouseEvent): void => {
    const button = buttonAt(event);
    if (!this.enabled || !button) return;
    this.used = true;
    this.buttons.tap(button.action);
  };

  private readonly preventMouse = (event: Event): void => {
    if (this.enabled) event.preventDefault();
  };

  private showStick(): void {
    if (!this.stick) return;
    const { x, y, dx, dy } = this.stick;
    const scale = Math.min(1, STICK_RADIUS / Math.max(1, Math.hypot(dx, dy)));
    this.onStick({
      ...{ x, y, offsetX: dx * scale, offsetY: dy * scale },
      sprinting: this.isSprinting,
    });
  }

  /** Um menu abriu ou a janela perdeu o foco: o "soltar" pode nunca chegar. */
  private readonly release = (): void => {
    for (const element of this.pressing.values()) element.classList.remove('is-pressed');
    this.pressing.clear();
    this.buttons.clear();
    this.stick = this.look = null;
    this.lookX = this.lookY = 0;
    this.used = false;
    this.onStick(null);
  };
}

function buttonAt(event: Event): { element: HTMLElement; action: string } | null {
  if (!(event.target instanceof Element)) return null;
  const element = event.target.closest<HTMLElement>('[data-action]');
  const action = element?.dataset.action;
  return element && action ? { element, action } : null;
}
