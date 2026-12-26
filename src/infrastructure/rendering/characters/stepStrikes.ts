export type Side = 'left' | 'right';

/** Em que ponto do ciclo, de 0 a 1, cada pé encosta no chão. */
export type Strikes = Readonly<Record<Side, number>>;

/** Quais pés tocaram o chão entre dois pontos do ciclo. Aceita a volta do fim para o começo. */
export function strikesBetween(strikes: Strikes, before: number, after: number): readonly Side[] {
  const passed = (point: number): boolean =>
    after >= before ? point > before && point <= after : point > before || point <= after;
  return (['left', 'right'] as const).filter((side) => passed(strikes[side]));
}
