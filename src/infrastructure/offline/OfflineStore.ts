import { WORLD_IDS, type WorldId } from '@domain/shared/ids';

/** Um arquivo desta versão. Nulo quando o próprio nome já muda com o conteúdo. */
export interface PublishedFile {
  readonly url: string;
  readonly revision: string | null;
}

export type AudioFormat = 'ogg' | 'mp3';

/** O que a página pede ao service worker. */
export type OfflineMessage =
  | { readonly type: 'keep_world'; readonly world: WorldId; readonly audio: AudioFormat }
  | { readonly type: 'activate' };

const CACHE = 'jungle-quest';
/** Pesados: só chegam quando o jogo os pede. O resto é o núcleo. */
const HEAVY = /^(models|textures|hdri|audio)\//;
const HOME = 'index.html';

type Fetch = (request: Request) => Promise<Response>;

/**
 * Os arquivos guardados para jogar sem internet. Cada um é guardado com a versão do seu conteúdo:
 * publicar de novo baixa só o que mudou, sem depender dos cabeçalhos do servidor.
 */
export class OfflineStore {
  private readonly files: ReadonlyMap<string, PublishedFile>;

  constructor(
    files: readonly PublishedFile[],
    /** A pasta em que o jogo foi publicado, com barra no fim. */
    private readonly base: string,
    private readonly caches: Pick<CacheStorage, 'open'>,
    private readonly fetch: Fetch,
  ) {
    this.files = new Map(files.map((file) => [file.url, file]));
  }

  /** Falhar aqui cancela a instalação: metade do núcleo não abre o jogo. */
  async installCore(): Promise<void> {
    const core = [...this.files.values()].filter(({ url }) => !HEAVY.test(url));
    await Promise.all(core.map((file) => this.keep(file)));
  }

  /** Apaga o que não pertence a esta versão. */
  async removeOld(): Promise<void> {
    const cache = await this.caches.open(CACHE);
    const current = new Set([...this.files.values()].map((file) => this.keyOf(file)));
    const saved = await cache.keys();
    await Promise.all(
      saved.filter(({ url }) => !current.has(url)).map((request) => cache.delete(request)),
    );
  }

  /**
   * O mundo inteiro, e não só a fase aberta: sem internet, a próxima fase também precisa abrir.
   * Um de cada vez, para não disputar a rede com o jogo.
   */
  async keepWorld(world: WorldId, audio: AudioFormat): Promise<void> {
    for (const file of this.files.values()) {
      if (!belongsTo(file.url, world) || this.isOtherFormat(file.url, audio)) continue;
      try {
        await this.keep(file);
      } catch {
        // Sem rede ou sem espaço: o que faltar será tentado na próxima vez que ele for jogado.
        return;
      }
    }
  }

  /** Nulo: não é um arquivo do jogo, e o navegador cuida dele. */
  respond(request: Request): Promise<Response> | null {
    if (request.method !== 'GET' || !request.url.startsWith(this.base)) return null;
    const { pathname } = new URL(request.url);
    const path = decodeURIComponent(pathname.slice(new URL(this.base).pathname.length));
    const file = this.files.get(request.mode === 'navigate' || path === '' ? HOME : path);
    return file ? this.keep(file) : null;
  }

  /** Devolve a cópia guardada ou baixa, guarda e devolve. */
  private async keep(file: PublishedFile): Promise<Response> {
    const cache = await this.caches.open(CACHE);
    const key = this.keyOf(file);
    const saved = await cache.match(key);
    if (saved) return saved;
    // `no-cache` pergunta ao servidor se a cópia do navegador ainda vale: sem isto, um arquivo
    // antigo poderia ser guardado como se fosse o novo.
    const response = await this.fetch(new Request(this.base + file.url, { cache: 'no-cache' }));
    if (!response.ok) throw new Error(`HTTP ${String(response.status)} em ${file.url}`);
    await cache.put(key, response.clone()).catch((error: unknown) => {
      // Sem espaço, o jogo continua pela rede. O núcleo é pequeno e já foi guardado.
      console.warn(`Não coube no aparelho: ${file.url}`, error);
    });
    return response;
  }

  private keyOf({ url, revision }: PublishedFile): string {
    return this.base + url + (revision === null ? '' : `?v=${revision}`);
  }

  /** Música e ambiente existem em dois formatos; cada navegador usa um. */
  private isOtherFormat(url: string, audio: AudioFormat): boolean {
    const other = audio === 'ogg' ? 'mp3' : 'ogg';
    return url.endsWith(`.${other}`) && this.files.has(url.replace(/\w+$/, audio));
  }
}

/** `textures/ice/`, `hdri/ice.hdr` e `boss_golem_ice.glb` são do gelo; sem nome de mundo, comum. */
export function belongsTo(url: string, world: WorldId): boolean {
  const owner = WORLD_IDS.find((id) => new RegExp(`[/_]${id}[/.]`).test(url));
  return owner === undefined || owner === world;
}
