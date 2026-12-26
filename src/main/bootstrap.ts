import '@presentation/styles/fonts.css';
import '@presentation/styles/base.css';

import { EventBus } from '@application/events/EventBus';
import { type GameEventMap } from '@application/events/GameEvent';
import { GameSession } from '@application/systems/GameSession';
import { LoadProgress } from '@application/use-cases/LoadProgress';
import { IndexedDbProgressRepository } from '@infrastructure/persistence/IndexedDbProgressRepository';
import { MemoryProgressRepository } from '@infrastructure/persistence/MemoryProgressRepository';
import { ResilientProgressRepository } from '@infrastructure/persistence/ResilientProgressRepository';
import { SystemClock } from '@infrastructure/system/SystemClock';
import { assetUrl } from '@main/config';
import { type GameServices } from '@main/game/GameServices';
import { showNotice } from '@presentation/components/Notice';
import { ptBR } from '@presentation/i18n/pt-BR';
import { showSplashScreen, waitForPlay } from '@presentation/screens/SplashScreen';
import { showStartupErrorScreen } from '@presentation/screens/StartupErrorScreen';

async function createGameServices(): Promise<GameServices> {
  const events = new EventBus<GameEventMap>((error, event) => {
    console.error(`Falha ao reagir a ${event.type}:`, error);
  });
  events.on('SaveWarning', ({ reason }) => {
    showNotice(document.body, ptBR.save[reason]);
  });
  events.on('SaveFailed', ({ cause }) => {
    console.error('Falha ao salvar o progresso:', cause);
    showNotice(document.body, ptBR.save.failed);
  });

  const repository = new ResilientProgressRepository(
    new IndexedDbProgressRepository(() => window.indexedDB, new SystemClock()),
    new MemoryProgressRepository(),
    (cause) => {
      console.warn('Sem armazenamento; usando a memória:', cause);
    },
  );
  const session = new GameSession(events);
  await new LoadProgress({ events, session, repository }).execute();
  return { events, session, repository };
}

/** Importação sob demanda: a página inicial não baixa Three.js nem Rapier à toa. */
const DEMOS: ReadonlyMap<string, (root: HTMLElement) => Promise<void>> = new Map([
  [
    'forest',
    async (root) => {
      const [{ runDemo }, { createForestDemo }] = await Promise.all([
        import('@main/demo/runDemo'),
        import('@main/demo/forestDemo'),
      ]);
      await runDemo(root, createForestDemo());
    },
  ],
  [
    'player',
    async (root) => {
      const [{ runDemo }, { createPlayerDemo }] = await Promise.all([
        import('@main/demo/runDemo'),
        import('@main/demo/playerDemo'),
      ]);
      await runDemo(root, await createPlayerDemo());
    },
  ],
]);

async function bootstrap(root: HTMLElement): Promise<void> {
  try {
    const demo = DEMOS.get(new URLSearchParams(window.location.search).get('demo') ?? '');
    if (demo) {
      await demo(root);
      return;
    }
    const screen = await showSplashScreen(root, assetUrl('ui/logo.webp'));
    const services = await createGameServices();
    await waitForPlay(screen);
    const { startGame } = await import('@main/game/startGame');
    startGame(root, services);
  } catch (error) {
    console.error('Falha ao iniciar o Jungle Quest:', error);
    showStartupErrorScreen(root, () => {
      window.location.reload();
    });
  }
}

// Sem #app no index.html, o body ainda permite mostrar a tela.
void bootstrap(document.getElementById('app') ?? document.body);
