import { describe, expect, it } from 'vitest';
import tokens from '@presentation/styles/tokens.css?raw';

function luminanceOf(name: string): number {
  const hex = new RegExp(`--color-${name}: #([0-9a-f]{6})`).exec(tokens)?.[1];
  if (!hex) throw new Error(`Cor ${name} não encontrada`);
  const [r = 0, g = 0, b = 0] = [0, 2, 4].map((i) => {
    const value = parseInt(hex.slice(i, i + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [x, y] = [luminanceOf(a), luminanceOf(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

describe('Contraste', () => {
  it.each([
    ['text', 'background'],
    ['text', 'raised-hover'],
    ['text-muted', 'background'],
    ['text-muted', 'raised-hover'],
    ['gold', 'background'],
    ['gold', 'raised'],
    ['danger', 'raised-hover'],
    ['background', 'gold'],
  ])('%s sobre %s passa de 4,5:1', (text, back) => {
    expect(contrast(text, back)).toBeGreaterThan(4.5);
  });
});
