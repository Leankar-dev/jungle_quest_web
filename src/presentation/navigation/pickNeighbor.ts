import { type MenuDirection } from '@application/ports/MenuInput';

export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** Sair do alinhamento custa mais que andar para a frente. */
const SIDEWAYS_COST = 2;
/** Bordas que apenas se encostam não contam como "ao lado". */
const TOLERANCE = 2;

/**
 * Navegação espacial: qual caixa está naquela direção? Vence a menor distância até a borda, com
 * peso extra para o que está fora da linha. Devolve o índice, ou nulo se não há nada lá.
 */
export function pickNeighbor(
  from: Box,
  candidates: readonly Box[],
  direction: MenuDirection,
): number | null {
  let best: number | null = null;
  let bestCost = Infinity;
  candidates.forEach((box, i) => {
    const { ahead, sideways } = distances(from, box, direction);
    if (ahead < -TOLERANCE) return;
    const cost = Math.max(0, ahead) + sideways * SIDEWAYS_COST;
    if (cost >= bestCost) return;
    best = i;
    bestCost = cost;
  });
  return best;
}

function distances(from: Box, to: Box, direction: MenuDirection) {
  const apartX = Math.max(0, to.left - from.right, from.left - to.right);
  const apartY = Math.max(0, to.top - from.bottom, from.top - to.bottom);
  switch (direction) {
    case 'up':
      return { ahead: from.top - to.bottom, sideways: apartX };
    case 'down':
      return { ahead: to.top - from.bottom, sideways: apartX };
    case 'left':
      return { ahead: from.left - to.right, sideways: apartY };
    case 'right':
      return { ahead: to.left - from.right, sideways: apartY };
  }
}
