import { describe, expect, it } from 'vitest';
import { describeError } from '@presentation/describeError';

const context = { version: '1.0.0', browser: 'Firefox', gpu: null, screen: '800 × 600' };

describe('Detalhes de um erro', () => {
  it('trazem versão, navegador, placa, tela e a causa', () => {
    const error = new Error('fase não abriu', { cause: new TypeError('rede') });
    const text = describeError(error, context);
    expect(text).toContain('Jungle Quest 1.0.0\nNavegador: Firefox\nPlaca de vídeo: sem WebGL 2');
    expect(text).toContain('Error: fase não abriu');
    expect(text).toContain('Causa: TypeError: rede');
  });

  it('não levam o endereço nem o que vem depois do ?', () => {
    const error = new Error('Falhou https://site.test/a.glb?nome=Ana');
    error.stack = 'abrir@http://localhost:5173/src/a.ts?t=1:10:5';
    const text = describeError(error, context);
    expect(text).toContain('Falhou /a.glb');
    expect(text).toContain('/src/a.ts:10:5');
    expect(text).not.toMatch(/https?:|localhost|Ana/);
  });

  it('título aparece uma vez só, com ou sem ele na pilha', () => {
    const error = new Error('oi');
    for (const stack of ['Error: oi\n  at x', 'x@y']) {
      error.stack = stack;
      expect(describeError(error, context).split('Error: oi')).toHaveLength(2);
    }
  });

  it('aceita o que nem erro é', () => {
    expect(describeError('texto solto', context)).toContain('texto solto');
  });
});
