import { describe, expect, it, vi } from 'vitest';
import { belongsTo, OfflineStore } from '@infrastructure/offline/OfflineStore';
import { levelRequests } from '@infrastructure/rendering/levels/levelAssets';
import { themeOf } from '@infrastructure/rendering/themes/themes';
import { LEVEL_IDS, worldOf } from '@domain/shared/ids';
import { loadLayout } from '../../doubles/openLevel';

const BASE = 'https://jogo.test/';
const FILES = [
  { url: 'index.html', revision: 'a1' },
  { url: 'assets/main-X1.js', revision: null },
  { url: 'models/common/star.glb', revision: 's1' },
  { url: 'models/forest/kit.glb', revision: 'f1' },
  { url: 'audio/music/forest.ogg', revision: 'o1' },
  { url: 'audio/music/forest.mp3', revision: 'm1' },
  { url: 'audio/sfx/click.mp3', revision: 'c1' },
  { url: 'hdri/desert.hdr', revision: 'd1' },
  { url: 'models/characters/boss_golem_ice.glb', revision: 'b1' },
];

function setup(saved = new Map<string, Response>(), files = FILES) {
  const cache = {
    match: (key: string) => Promise.resolve(saved.get(key)?.clone()),
    put: vi.fn((key: string, response: Response) => {
      saved.set(key, response);
      return Promise.resolve();
    }),
    keys: () => Promise.resolve([...saved.keys()].map((url) => new Request(url))),
    delete: ({ url }: Request) => Promise.resolve(saved.delete(url)),
  };
  const fetched: string[] = [];
  const fetch = vi.fn((request: Request) => {
    fetched.push(request.url.slice(BASE.length));
    return Promise.resolve(new Response(`conteúdo de ${request.url}`));
  });
  const caches = { open: () => Promise.resolve(cache as unknown as Cache) };
  return { store: new OfflineStore(files, BASE, caches, fetch), saved, fetched, fetch, cache };
}

describe('Arquivos para jogar sem internet', () => {
  it('na instalação, guarda só o núcleo', async () => {
    const { store, fetched } = setup();
    await store.installCore();
    expect(fetched).toEqual(['index.html', 'assets/main-X1.js']);
  });

  it('se faltar um pedaço do núcleo, a instalação falha', async () => {
    const { store, fetch } = setup();
    fetch.mockResolvedValueOnce(new Response('', { status: 404 }));
    await expect(store.installCore()).rejects.toThrow('404');
  });

  it('o que foi pedido uma vez não volta à rede', async () => {
    const { store, fetched } = setup();
    const ask = () => store.respond(new Request(`${BASE}models/forest/kit.glb`));
    await ask();
    expect(await (await ask())?.text()).toContain('kit.glb');
    expect(fetched).toEqual(['models/forest/kit.glb']);
  });

  it('a página inicial responde pelo endereço da pasta, com ou sem parâmetros', async () => {
    const { store, fetched } = setup();
    await store.respond(new Request(`${BASE}?demo=forest`));
    expect(fetched).toEqual(['index.html']);
  });

  it('o que não é do jogo fica com o navegador', () => {
    const { store } = setup();
    expect(store.respond(new Request('https://outro.test/index.html'))).toBeNull();
    expect(store.respond(new Request(`${BASE}desconhecido.png`))).toBeNull();
    expect(store.respond(new Request(`${BASE}index.html`, { method: 'POST' }))).toBeNull();
    expect(store.respond(new Request(`${BASE}pagina/que/nao-existe`))).toBeNull();
  });

  it('guarda o mundo jogado e o que é comum, em um formato de áudio só', async () => {
    const { store, fetched } = setup();
    await store.keepWorld('forest', 'ogg');
    expect(fetched).toEqual([
      'index.html',
      'assets/main-X1.js',
      'models/common/star.glb',
      'models/forest/kit.glb',
      'audio/music/forest.ogg',
      'audio/sfx/click.mp3',
    ]);
  });

  it('sem rede no meio do caminho, guarda o que deu e não reclama', async () => {
    const { store, fetch, saved } = setup();
    fetch.mockResolvedValueOnce(new Response('ok')).mockRejectedValue(new TypeError('sem rede'));
    await store.keepWorld('forest', 'ogg');
    expect(saved.size).toBe(1);
  });

  it('sem espaço, a resposta chega mesmo assim', async () => {
    const { store, cache } = setup();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    cache.put.mockRejectedValueOnce(new Error('QuotaExceededError'));
    const response = await store.respond(new Request(`${BASE}hdri/desert.hdr`));
    expect(response?.ok).toBe(true);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it('versão nova: baixa só o que mudou e apaga o antigo', async () => {
    const first = setup();
    await first.store.installCore();
    await first.store.keepWorld('forest', 'ogg');
    const files = FILES.map((file) =>
      file.url === 'models/forest/kit.glb' ? { ...file, revision: 'f2' } : file,
    );
    const second = setup(first.saved, files);
    await second.store.installCore();
    await second.store.removeOld();
    await second.store.keepWorld('forest', 'ogg');
    expect(second.fetched).toEqual(['models/forest/kit.glb']);
    expect([...second.saved.keys()].filter((key) => key.includes('kit.glb'))).toEqual([
      `${BASE}models/forest/kit.glb?v=f2`,
    ]);
  });
});

it.each(LEVEL_IDS)('%s só usa arquivos do próprio mundo ou comuns', async (id) => {
  const layout = await loadLayout(id);
  const world = worldOf(id);
  const paths = levelRequests(layout, themeOf(world, layout.storm)).map(({ path }) => path);
  expect(paths.filter((path) => !belongsTo(path, world))).toEqual([]);
});
