/**
 * Fração do caminho a percorrer em `deltaSeconds`. Multiplicar por um número fixo a cada quadro
 * ficaria mais rápido em telas de 144 Hz; a exponencial dá o mesmo resultado em qualquer taxa.
 */
export const smoothingFactor = (ratePerSecond: number, deltaSeconds: number): number =>
  1 - Math.exp(-ratePerSecond * deltaSeconds);

export const lerp = (from: number, to: number, fraction: number): number =>
  from + (to - from) * fraction;

/** Interpola ângulos pelo lado mais curto: de 170° a -170° são 20°, e não 340°. */
export function lerpAngle(from: number, to: number, fraction: number): number {
  const turn = Math.PI * 2;
  const difference = ((((to - from + Math.PI) % turn) + turn) % turn) - Math.PI;
  return from + difference * fraction;
}

/** Anda no máximo `step` em direção ao alvo, sem passar dele. */
export function approach(current: number, target: number, step: number): number {
  return Math.abs(target - current) <= step ? target : current + Math.sign(target - current) * step;
}
