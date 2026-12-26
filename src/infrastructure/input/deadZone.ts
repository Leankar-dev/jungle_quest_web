/** Um analógico em repouso raramente marca zero. */
const DEAD_ZONE = 0.18;
/** Muitos não chegam a 1 nem no fim do curso. */
const FULL_TILT = 0.95;

export interface Stick {
  readonly x: number;
  readonly y: number;
  /** De 0 a 1. */
  readonly size: number;
}

/**
 * Zona morta circular: mede a distância até o centro, e não cada eixo. Por eixo, andar quase
 * reto "grudaria" nas quatro direções. O que sobra é reescalado para começar suave, do zero.
 */
export function applyDeadZone(x: number, y: number): Stick {
  const length = Math.hypot(x, y);
  if (length <= DEAD_ZONE) return { x: 0, y: 0, size: 0 };
  const size = Math.min(1, (length - DEAD_ZONE) / (FULL_TILT - DEAD_ZONE));
  return { x: (x / length) * size, y: (y / length) * size, size };
}
