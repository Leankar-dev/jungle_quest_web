import { describe, expect, it } from 'vitest';
import { type Box, pickNeighbor } from '@presentation/navigation/pickNeighbor';

const box = (left: number, top: number, width = 100, height = 40): Box => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

describe('Navegação espacial', () => {
  const from = box(0, 100);

  it('vai ao mais próximo naquela direção', () => {
    const others = [box(0, 200), box(0, 150), box(0, 0)];
    expect(pickNeighbor(from, others, 'down')).toBe(1);
    expect(pickNeighbor(from, others, 'up')).toBe(2);
  });

  it('prefere o alinhado a um mais perto, porém ao lado', () => {
    expect(pickNeighbor(from, [box(160, 145), box(0, 180)], 'down')).toBe(1);
  });

  it('chega a um botão fora da linha quando é o único', () => {
    expect(pickNeighbor(from, [box(400, 300)], 'right')).toBe(0);
  });

  it('sem nada naquela direção, fica onde está', () => {
    expect(pickNeighbor(from, [box(0, 200)], 'left')).toBeNull();
  });
});
