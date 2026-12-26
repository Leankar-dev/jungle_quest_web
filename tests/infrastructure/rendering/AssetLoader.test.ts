import { describe, expect, it, vi } from 'vitest';
import {
  AssetLoader,
  AssetLoadError,
  type AssetRequest,
  type FetchAsset,
} from '@infrastructure/rendering/assets/AssetLoader';

const star: AssetRequest = { path: 'models/star.glb', type: 'model' };
const sky: AssetRequest = { path: 'hdri/forest.hdr', type: 'hdri' };

function create(fetchAsset: FetchAsset<string> = ({ path }) => Promise.resolve(`dados:${path}`)) {
  const load = vi.fn(fetchAsset);
  const dispose = vi.fn<(asset: string) => void>();
  const wait = vi.fn(() => Promise.resolve());
  return { load, dispose, wait, loader: new AssetLoader({ load, dispose, wait }) };
}

describe('Cache e contagem de uso', () => {
  it('o mesmo arquivo pedido duas vezes é baixado uma só', async () => {
    const { loader, load } = create();
    const [first, second] = await Promise.all([loader.loadAll([star]), loader.loadAll([star])]);
    expect(load).toHaveBeenCalledTimes(1);
    expect(first.get(star.path)).toBe(second.get(star.path));
  });

  it('só libera quando ninguém mais usa', async () => {
    const { loader, dispose } = create();
    const first = await loader.loadAll([star, sky]);
    const second = await loader.loadAll([star]);
    first.release();
    await Promise.resolve();
    expect(dispose.mock.calls).toEqual([['dados:hdri/forest.hdr']]);
    second.release();
    await Promise.resolve();
    expect(dispose).toHaveBeenCalledTimes(2);
  });

  it('liberar duas vezes o mesmo pacote não tira o uso de outra cena', async () => {
    const { loader, dispose } = create();
    const first = await loader.loadAll([star]);
    await loader.loadAll([star]);
    first.release();
    first.release();
    await Promise.resolve();
    expect(dispose).not.toHaveBeenCalled();
  });

  it('depois de liberado, pedir de novo baixa de novo', async () => {
    const { loader, load } = create();
    (await loader.loadAll([star])).release();
    await loader.loadAll([star]);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('pedir ao pacote um arquivo que não estava na lista é erro', async () => {
    const bundle = await create().loader.loadAll([star]);
    expect(() => bundle.get('outro.glb')).toThrow('outro.glb');
  });
});

describe('Progresso', () => {
  it('considera os bytes, nunca volta e termina em 1', async () => {
    const { loader } = create((request, onBytes) => {
      const total = request === star ? 100 : 300;
      onBytes(total / 2, total);
      onBytes(total, total);
      return Promise.resolve(request.path);
    });
    const seen: number[] = [];
    await loader.loadAll([star, sky], (fraction) => seen.push(fraction));
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(seen.at(-1)).toBe(1);
  });
});

describe('Falhas', () => {
  it('tenta mais 2 vezes antes de desistir', async () => {
    let attempts = 0;
    const { loader, wait } = create(() => {
      attempts++;
      return attempts < 3 ? Promise.reject(new Error('rede')) : Promise.resolve('ok');
    });
    expect((await loader.loadAll([star])).get(star.path)).toBe('ok');
    expect(wait).toHaveBeenCalledTimes(2);
  });

  it('na terceira falha diz qual arquivo e libera os que já tinham vindo', async () => {
    const { loader, load, dispose } = create(({ path }) =>
      path === sky.path ? Promise.reject(new Error('404')) : Promise.resolve(path),
    );
    const failure = loader.loadAll([star, sky]);
    await expect(failure).rejects.toBeInstanceOf(AssetLoadError);
    await expect(failure).rejects.toThrow('hdri/forest.hdr');
    expect(load.mock.calls.filter(([request]) => request === sky)).toHaveLength(3);
    expect(dispose).toHaveBeenCalledExactlyOnceWith(star.path);
  });

  it('uma falha não fica no cache: repetir pode dar certo', async () => {
    let online = false;
    const { loader } = create(() => (online ? Promise.resolve('ok') : Promise.reject(new Error())));
    await expect(loader.loadAll([star])).rejects.toThrow();
    online = true;
    expect((await loader.loadAll([star])).get(star.path)).toBe('ok');
  });
});
