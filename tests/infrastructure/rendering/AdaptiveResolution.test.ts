import { describe, expect, it } from 'vitest';
import { AdaptiveResolution, MIN_SCALE } from '@infrastructure/rendering/AdaptiveResolution';

/** Joga por alguns segundos em uma placa cujo quadro demora `frameMs(escala)`. */
function play(
  resolution: AdaptiveResolution,
  seconds: number,
  frameMs: (scale: number) => number,
): number {
  let changes = 0;
  for (let time = 0; time < seconds;) {
    // O monitor nunca mostra mais de 60 quadros por segundo.
    const delta = Math.max(1 / 60, frameMs(resolution.scale) / 1000);
    if (resolution.measure(delta)) changes++;
    time += delta;
  }
  return changes;
}

describe('Resolução automática', () => {
  it('com folga, não mexe em nada', () => {
    const resolution = new AdaptiveResolution();
    expect(play(resolution, 60, () => 10)).toBe(0);
    expect(resolution.scale).toBe(1);
  });

  it('encolhe um passo por vez, só até alcançar a meta', () => {
    const resolution = new AdaptiveResolution();
    expect(play(resolution, 3, (scale) => 24 * scale)).toBe(1);
    expect(resolution.scale).toBeCloseTo(0.9);
    play(resolution, 20, (scale) => 24 * scale);
    expect(24 * resolution.scale).toBeLessThan(1000 / 55);
  });

  it('nunca passa do limite, por mais lento que esteja', () => {
    const resolution = new AdaptiveResolution();
    play(resolution, 9, (scale) => 90 * scale);
    expect(resolution.scale).toBeCloseTo(MIN_SCALE);
  });

  it('não oscila: em dez minutos no limite da placa, muda poucas vezes', () => {
    const resolution = new AdaptiveResolution();
    expect(play(resolution, 600, (scale) => 20 * scale)).toBeLessThan(10);
  });

  it('devolve a resolução quando a cena fica leve', () => {
    const resolution = new AdaptiveResolution();
    play(resolution, 20, (scale) => 24 * scale);
    play(resolution, 180, () => 9);
    expect(resolution.scale).toBe(1);
  });

  it('um engasgo isolado não conta', () => {
    const resolution = new AdaptiveResolution();
    play(resolution, 5, () => 12);
    resolution.measure(0.4);
    expect(play(resolution, 5, () => 12)).toBe(0);
  });

  it('se encolher não ajuda, devolve a imagem: o limite não é a placa', () => {
    const resolution = new AdaptiveResolution();
    // Economia de bateria: 30 quadros por segundo em qualquer tamanho.
    play(resolution, 12, () => 33.3);
    expect(resolution.scale).toBe(1);
    expect(play(resolution, 60, () => 33.3)).toBe(0);
  });

  it('um monitor de 56 Hz não faz a imagem encolher', () => {
    const resolution = new AdaptiveResolution();
    expect(play(resolution, 60, () => 17.9)).toBe(0);
  });

  it('com quadros perdidos, reconhece o ritmo do monitor e encolhe', () => {
    const resolution = new AdaptiveResolution();
    let frame = 0;
    for (let i = 0; i < 200; i++) resolution.measure(frame++ % 4 === 0 ? 2 / 60 : 1 / 60);
    expect(resolution.scale).toBeLessThan(1);
  });

  it('recomeçar volta ao tamanho cheio', () => {
    const resolution = new AdaptiveResolution();
    play(resolution, 10, (scale) => 30 * scale);
    resolution.reset();
    expect(resolution.scale).toBe(1);
  });
});
