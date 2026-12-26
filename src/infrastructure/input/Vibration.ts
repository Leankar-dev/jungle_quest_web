import { type GameEvent, type GameEventBus } from '@application/events/GameEvent';

/** Em milissegundos. Curtas: um tranco, e não um telefone tocando. */
const PULSES = {
  PlayerHurt: 60,
  LifeLost: 160,
  EnemyHurt: 25,
  BossHurt: 40,
  BossDefeated: 200,
} as const satisfies Partial<Record<GameEvent['type'], number>>;

/** Faz o celular vibrar nas pancadas. Onde não há suporte, como no iPhone, nada acontece. */
export function connectVibration(
  events: GameEventBus,
  isOn: () => boolean,
  vibrate: ((milliseconds: number) => void) | null,
): void {
  if (!vibrate) return;
  for (const [type, milliseconds] of Object.entries(PULSES)) {
    events.on(type as keyof typeof PULSES, () => {
      if (isOn()) vibrate(milliseconds);
    });
  }
}

export function findVibration(): ((milliseconds: number) => void) | null {
  if (!('vibrate' in navigator)) return null;
  return (milliseconds) => {
    navigator.vibrate(milliseconds);
  };
}
