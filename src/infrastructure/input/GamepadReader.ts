import { type DeviceReading } from './DeviceReading';
import { applyDeadZone } from './deadZone';

/** Posições do layout "standard", igual em Xbox e PlayStation. */
const BUTTON = { jump: 0, attack: 2, sprint: 7, pause: 9 } as const;
const TRIGGER_THRESHOLD = 0.3;
const LOOK_RADIANS_PER_SECOND = 3.2;

/** O navegador não avisa quando um botão muda: é preciso perguntar a cada passo. */
export class GamepadReader {
  private wasPauseDown = false;
  /** Apertados quando o menu fechou: só voltam a valer depois de soltos. */
  private readonly muted = new Set<number>();
  private muteNext = false;

  constructor(private readonly getGamepads: () => readonly (Gamepad | null)[]) {}

  /** O A que escolheu "Continuar" não pode virar um pulo. */
  muteHeldButtons(): void {
    this.muteNext = true;
  }

  read(deltaSeconds: number): DeviceReading {
    const pad = this.getGamepads().find((candidate) => candidate?.mapping === 'standard');
    const axis = (index: number) => pad?.axes[index] ?? 0;
    const isHeld = (index: number) => (pad?.buttons[index]?.value ?? 0) > TRIGGER_THRESHOLD;
    for (const index of Object.values(BUTTON)) {
      if (!isHeld(index)) this.muted.delete(index);
      else if (this.muteNext) this.muted.add(index);
    }
    this.muteNext = false;
    const isDown = (index: number) => isHeld(index) && !this.muted.has(index);

    const move = applyDeadZone(axis(0), axis(1));
    const look = applyDeadZone(axis(2), axis(3));
    const turn = LOOK_RADIANS_PER_SECOND * deltaSeconds;
    const pauseDown = isDown(BUTTON.pause);
    const pause = pauseDown && !this.wasPauseDown;
    this.wasPauseDown = pauseDown;

    const intent = {
      // No controle, para cima é negativo. O `|| 0` evita o "-0".
      move: { x: move.x, y: -move.y || 0 },
      // Ao quadrado: gira devagar perto do centro (mirar) e depressa no fim do curso.
      look: { x: look.x * look.size * turn, y: -look.y * look.size * turn || 0 },
      jump: isDown(BUTTON.jump),
      attack: isDown(BUTTON.attack),
      sprint: isDown(BUTTON.sprint),
      pause,
    };
    const used =
      move.size > 0 || look.size > 0 || pauseDown || intent.jump || intent.attack || intent.sprint;
    return { used, intent };
  }
}
