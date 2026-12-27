import { type WorldId } from '@domain/shared/ids';
import { type OfflineMessage } from './OfflineStore';

/** O lado da página: instala o service worker e conversa com ele. */
export class OfflineClient {
  private registration: ServiceWorkerRegistration | null = null;

  constructor(
    private readonly container: ServiceWorkerContainer,
    private readonly onUpdateReady: () => void,
  ) {}

  async register(url: string): Promise<void> {
    // `none`: o próprio sw.js nunca vem do cache do navegador, ou a versão nova demoraria a chegar.
    const registration = await this.container.register(url, { updateViaCache: 'none' });
    this.registration = registration;
    this.announceWaiting();
    registration.addEventListener('updatefound', () => {
      registration.installing?.addEventListener('statechange', () => {
        this.announceWaiting();
      });
    });
  }

  /** Pergunta se há versão nova. O navegador só faz isso sozinho ao abrir a página. */
  checkForUpdate(): void {
    this.registration?.update().catch(() => undefined);
  }

  async keepWorld(world: WorldId): Promise<void> {
    const { active } = await this.container.ready;
    const audio = new Audio().canPlayType('audio/ogg; codecs="vorbis"') === '' ? 'mp3' : 'ogg';
    active?.postMessage({ type: 'keep_world', world, audio } satisfies OfflineMessage);
  }

  /** Troca de versão e recarrega. Outra aba aberta continua como está. */
  update(): void {
    const waiting = this.registration?.waiting;
    if (!waiting) return;
    this.container.addEventListener(
      'controllerchange',
      () => {
        window.location.reload();
      },
      { once: true },
    );
    waiting.postMessage({ type: 'activate' } satisfies OfflineMessage);
  }

  private announceWaiting(): void {
    const { waiting, active } = this.registration ?? {};
    // Sem outra ativa, é a primeira visita: não há versão antiga para trocar. O estado também conta:
    // o Safari ainda mostra como "à espera" a primeira versão, que já está assumindo a página.
    if (waiting?.state !== 'installed' || !active || !this.container.controller) return;
    this.onUpdateReady();
  }
}
