import { type Clock } from '@application/ports/Clock';
import {
  type LoadedProgress,
  type ProgressRepository,
} from '@application/ports/ProgressRepository';
import { PlayerProgress } from '@domain/progress/PlayerProgress';
import { decodeSave, encodeSave } from './saveFile';

const DATABASE = 'jungle-quest';
/** Versão das "gavetas" do banco. A versão dos dados do jogo fica em saveFile.ts. */
const DATABASE_VERSION = 1;
const STORE = 'saves';
const CURRENT_KEY = 'current';

export class IndexedDbProgressRepository implements ProgressRepository {
  private database: Promise<IDBDatabase> | null = null;

  /** `getFactory` é função porque só ler `window.indexedDB` já pode falhar em modo privado. */
  constructor(
    private readonly getFactory: () => IDBFactory,
    private readonly clock: Clock,
  ) {}

  async load(): Promise<LoadedProgress> {
    const database = await this.open();
    const request = database.transaction(STORE).objectStore(STORE).get(CURRENT_KEY);
    const raw = await settle<unknown>(request);
    if (raw === undefined) return { progress: PlayerProgress.empty(), origin: 'new' };

    const decoded = decodeSave(raw);
    if (decoded.ok) return { progress: decoded.value, origin: 'saved' };
    if (decoded.error === 'newer_version') {
      // Página antiga em cache: não toque no salvamento, que a versão nova sabe ler.
      throw new Error('O salvamento é de uma versão mais nova do jogo');
    }
    await this.write(`corrupted-${String(this.clock.now())}`, raw);
    return { progress: PlayerProgress.empty(), origin: 'corrupted' };
  }

  save(progress: PlayerProgress): Promise<void> {
    return this.write(CURRENT_KEY, encodeSave(progress, this.clock.now()));
  }

  private async write(key: string, value: unknown): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction(STORE, 'readwrite');
    transaction.objectStore(STORE).put(value, key);
    // Só o fim da transação garante a gravação; o sucesso do put() sozinho, não.
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => {
        resolve();
      };
      transaction.onabort = () => {
        reject(transaction.error ?? new Error('Gravação cancelada'));
      };
    });
  }

  private open(): Promise<IDBDatabase> {
    this.database ??= this.connect().catch((error: unknown) => {
      this.database = null;
      throw error;
    });
    return this.database;
  }

  private async connect(): Promise<IDBDatabase> {
    const request = this.getFactory().open(DATABASE, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE);
    };
    const database = await settle(request);
    const forget = () => {
      this.database = null;
    };
    database.onclose = forget;
    // Outra aba quer atualizar o banco: solte-o, e a próxima gravação reabre.
    database.onversionchange = () => {
      database.close();
      forget();
    };
    return database;
  }
}

function settle<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('Falha no IndexedDB'));
    };
  });
}
