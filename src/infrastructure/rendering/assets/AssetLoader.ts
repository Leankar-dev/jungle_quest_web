export type AssetType = 'model' | 'hdri' | 'color' | 'data';

export interface AssetRequest {
  /** Caminho dentro de assets/. Identifica o arquivo no cache. */
  readonly path: string;
  /** `color` é textura em sRGB; `data` (relevo, aspereza) é linear. */
  readonly type: AssetType;
}

export type OnBytes = (loaded: number, total: number) => void;
export type FetchAsset<A> = (request: AssetRequest, onBytes: OnBytes) => Promise<A>;

export interface AssetLoaderOptions<A> {
  readonly load: FetchAsset<A>;
  readonly dispose: (asset: A) => void;
  readonly wait: (milliseconds: number) => Promise<void>;
}

/** Os arquivos de uma cena. Quem recebeu precisa chamar `release()` ao sair dela. */
export interface AssetBundle<A> {
  get(path: string): A;
  readonly all: readonly A[];
  release(): void;
}

export class AssetLoadError extends Error {
  override readonly name = 'AssetLoadError';

  constructor(path: string, cause: unknown) {
    super(`Não foi possível carregar ${path}`, { cause });
  }
}

/** Uma espera antes de cada nova tentativa: são 3 tentativas ao todo. */
const RETRY_DELAYS_MS = [500, 1500];

interface CacheEntry<A> {
  readonly asset: Promise<A>;
  users: number;
}

export class AssetLoader<A> {
  private readonly cache = new Map<string, CacheEntry<A>>();

  constructor(private readonly options: AssetLoaderOptions<A>) {}

  async loadAll(
    requests: readonly AssetRequest[],
    onProgress: (fraction: number) => void = () => undefined,
  ): Promise<AssetBundle<A>> {
    const progress = new ByteProgress(requests.length, onProgress);
    const results = await Promise.allSettled(
      requests.map(async (request, index) => {
        const asset = await this.acquire(request, (loaded, total) => {
          progress.report(index, loaded, total);
        });
        progress.finish(index);
        return [request.path, asset] as const;
      }),
    );

    const loaded = results.flatMap((result) =>
      result.status === 'fulfilled' ? [result.value] : [],
    );
    const failure = results.find((result) => result.status === 'rejected');
    if (failure) {
      for (const [path] of loaded) this.release(path);
      throw failure.reason;
    }
    return this.createBundle(new Map(loaded));
  }

  private createBundle(assets: ReadonlyMap<string, A>): AssetBundle<A> {
    let released = false;
    return {
      all: [...assets.values()],
      get: (path) => {
        const asset = assets.get(path);
        if (asset === undefined) throw new Error(`${path} não está na lista de recursos da cena`);
        return asset;
      },
      release: () => {
        if (released) return;
        released = true;
        for (const path of assets.keys()) this.release(path);
      },
    };
  }

  private async acquire(request: AssetRequest, onBytes: OnBytes): Promise<A> {
    const entry = this.cache.get(request.path) ?? {
      asset: this.loadWithRetries(request, onBytes),
      users: 0,
    };
    entry.users++;
    this.cache.set(request.path, entry);
    try {
      return await entry.asset;
    } catch (error) {
      // Falha não fica guardada: a próxima cena (ou o botão "tentar de novo") baixa outra vez.
      if (this.cache.get(request.path) === entry) this.cache.delete(request.path);
      throw error;
    }
  }

  private release(path: string): void {
    const entry = this.cache.get(path);
    if (!entry) return;
    entry.users--;
    if (entry.users > 0) return;
    this.cache.delete(path);
    void entry.asset.then(this.options.dispose);
  }

  private async loadWithRetries(request: AssetRequest, onBytes: OnBytes): Promise<A> {
    for (const delay of RETRY_DELAYS_MS) {
      try {
        return await this.options.load(request, onBytes);
      } catch {
        await this.options.wait(delay);
      }
    }
    try {
      return await this.options.load(request, onBytes);
    } catch (cause) {
      throw new AssetLoadError(request.path, cause);
    }
  }
}

/** Soma os bytes de todos os arquivos, para um HDRI de 7 MB pesar mais que um ícone. */
class ByteProgress {
  private readonly files: { loaded: number; total: number; done: boolean }[];
  private highest = 0;

  constructor(
    count: number,
    private readonly onProgress: (fraction: number) => void,
  ) {
    this.files = Array.from({ length: count }, () => ({ loaded: 0, total: 0, done: false }));
  }

  report(index: number, loaded: number, total: number): void {
    const file = this.files[index];
    if (!file) return;
    file.loaded = Math.min(loaded, total);
    file.total = total;
    this.publish();
  }

  finish(index: number): void {
    const file = this.files[index];
    if (!file) return;
    file.loaded = file.total;
    file.done = true;
    this.publish();
  }

  private publish(): void {
    const started = this.files.filter((file) => file.total > 0 || file.done);
    const loaded = started.reduce((sum, file) => sum + file.loaded, 0);
    const total = started.reduce((sum, file) => sum + file.total, 0);
    const known = started.length / this.files.length;
    const everythingDone = this.files.every((file) => file.done);
    const fraction = everythingDone ? 1 : (total === 0 ? 0 : loaded / total) * known;
    // Descobrir o tamanho de mais um arquivo faria a barra voltar; ela só avança.
    if (fraction <= this.highest) return;
    this.highest = fraction;
    this.onProgress(fraction);
  }
}
