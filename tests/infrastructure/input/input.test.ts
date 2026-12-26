import { describe, expect, it } from 'vitest';
import { applyDeadZone } from '@infrastructure/input/deadZone';
import { GamepadReader } from '@infrastructure/input/GamepadReader';
import { HeldButtons } from '@infrastructure/input/HeldButtons';

describe('Zona morta', () => {
  it('ignora a folga do analógico em qualquer direção', () => {
    expect(applyDeadZone(0.12, -0.12).size).toBe(0);
  });

  it('é circular: preserva a direção e chega a 1 no fim do curso', () => {
    const { x, y } = applyDeadZone(0.6, 0.1);
    expect(y / x).toBeCloseTo(0.1 / 0.6);
    expect(applyDeadZone(0.7, 0.7).size).toBe(1);
  });

  it('começa do zero logo depois da borda, sem salto', () => {
    expect(applyDeadZone(0.19, 0).size).toBeLessThan(0.02);
  });
});

describe('Botões', () => {
  it('um toque rápido aparece em uma leitura só', () => {
    const buttons = new HeldButtons();
    buttons.press('Space');
    buttons.release('Space');
    expect(buttons.isDown('Space')).toBe(true);
    buttons.endRead();
    expect(buttons.isDown('Space')).toBe(false);
  });

  it('segurar vale em todas as leituras, mas só a primeira é "apertou"', () => {
    const buttons = new HeldButtons();
    buttons.press('KeyP');
    expect(buttons.wasPressed('KeyP')).toBe(true);
    buttons.endRead();
    expect([buttons.isDown('KeyP'), buttons.wasPressed('KeyP')]).toEqual([true, false]);
    buttons.clear();
    expect(buttons.isDown('KeyP')).toBe(false);
  });
});

describe('Controle', () => {
  const createPad = (axes: readonly number[], pressed: readonly number[] = []) =>
    ({
      mapping: 'standard',
      axes,
      buttons: Array.from({ length: 17 }, (_, i) => ({ value: pressed.includes(i) ? 1 : 0 })),
    }) as unknown as Gamepad;

  it('traduz analógicos e botões em intenções', () => {
    const reader = new GamepadReader(() => [null, createPad([0, -1, 1, 0], [0, 7])]);
    const { used, intent } = reader.read(0.1);
    expect(used).toBe(true);
    expect(intent).toMatchObject({ move: { x: 0, y: 1 }, jump: true, sprint: true, attack: false });
    expect(intent.look.x).toBeCloseTo(0.32);
  });

  it('pausa uma vez por aperto', () => {
    const reader = new GamepadReader(() => [createPad([0, 0, 0, 0], [9])]);
    expect([reader.read(0.1).intent.pause, reader.read(0.1).intent.pause]).toEqual([true, false]);
  });

  it('sem controle, ou parado, não toma o lugar do teclado', () => {
    expect(new GamepadReader(() => []).read(0.1).used).toBe(false);
    expect(new GamepadReader(() => [createPad([0.05, 0.1, 0, 0])]).read(0.1).used).toBe(false);
  });
});
