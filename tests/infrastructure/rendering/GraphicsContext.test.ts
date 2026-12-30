import { describe, expect, it, vi } from 'vitest';
import {
  GraphicsContext,
  GraphicsLostError,
  orAborted,
} from '@infrastructure/rendering/GraphicsContext';

/** Uma placa de vídeo de mentira, que volta depois de tantas esperas. */
function setup({ returnsAfter = Infinity, hiddenFor = 0 } = {}) {
  let lost = false;
  let waits = 0;
  const context = new GraphicsContext({
    isLost: () => lost,
    isHidden: () => waits <= hiddenFor,
    wait: () => {
      if (++waits >= returnsAfter) lost = false;
      return Promise.resolve();
    },
  });
  const lose = () => {
    lost = true;
    context.noteLoss();
  };
  return { context, lose };
}

describe('Perda da placa de vídeo', () => {
  it('sem perda, o trabalho roda uma vez só', async () => {
    const work = vi.fn(() => Promise.resolve('pronto'));
    await expect(setup().context.run(work)).resolves.toBe('pronto');
    expect(work).toHaveBeenCalledTimes(1);
  });

  it('perdida no meio: espera a volta e refaz o trabalho', async () => {
    const { context, lose } = setup({ returnsAfter: 3 });
    const work = vi.fn(() => {
      if (work.mock.calls.length > 1) return Promise.resolve('pronto');
      lose();
      // O que a biblioteca de efeitos faz no iPhone.
      return Promise.reject(new TypeError('null is not an object'));
    });
    await expect(context.run(work)).resolves.toBe('pronto');
    expect(work).toHaveBeenCalledTimes(2);
  });

  it('se ela não volta, o erro diz a causa verdadeira', async () => {
    const { context, lose } = setup();
    const work = () => {
      lose();
      return Promise.reject(new TypeError('null is not an object'));
    };
    await expect(context.run(work)).rejects.toBeInstanceOf(GraphicsLostError);
  });

  it('perdida duas vezes seguidas: desiste, em vez de tentar para sempre', async () => {
    const { context, lose } = setup({ returnsAfter: 1 });
    const cause = new TypeError('null is not an object');
    const work = vi.fn(() => {
      lose();
      return Promise.reject(cause);
    });
    await expect(context.run(work)).rejects.toMatchObject({ name: 'GraphicsLostError', cause });
    expect(work).toHaveBeenCalledTimes(2);
  });

  it('um erro sem relação com a placa passa intacto, sem nova tentativa', async () => {
    const error = new Error('arquivo');
    const work = vi.fn(() => Promise.reject(error));
    await expect(setup().context.run(work)).rejects.toBe(error);
    expect(work).toHaveBeenCalledTimes(1);
  });

  it('em segundo plano, o prazo não corre', async () => {
    const { context, lose } = setup({ returnsAfter: 100, hiddenFor: 95 });
    lose();
    await expect(context.whenReady()).resolves.toBeUndefined();
  });

  it('a perda interrompe uma espera que não terminaria', async () => {
    const { context, lose } = setup({ returnsAfter: 1 });
    let attempts = 0;
    const result = context.run((lost) => {
      if (++attempts > 1) return Promise.resolve('pronto');
      queueMicrotask(lose);
      return orAborted(new Promise<string>(() => undefined), lost);
    });
    await expect(result).resolves.toBe('pronto');
  });
});
