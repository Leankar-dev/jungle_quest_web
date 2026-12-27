/** Nem todo navegador tem controles, e fora do HTTPS alguns escondem a função. */
export function readGamepads(source: Partial<Pick<Navigator, 'getGamepads'>> = navigator) {
  return source.getGamepads?.() ?? [];
}
