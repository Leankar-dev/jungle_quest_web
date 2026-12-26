/** Brilho de uma chama, em torno de 1. Ondas que nunca se alinham parecem acaso, sem sorteio. */
export const flicker = (seconds: number): number =>
  1 +
  Math.sin(seconds * 9.1) * 0.09 +
  Math.sin(seconds * 14.7 + 1.3) * 0.07 +
  Math.sin(seconds * 23.9 + 4.1) * 0.05;
