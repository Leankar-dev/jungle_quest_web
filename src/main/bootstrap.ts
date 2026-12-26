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
import { showNotice } from '@presentation/components/Notice';
import { ptBR } from '@presentation/i18n/pt-BR';
import { showSplashScreen } from '@presentation/screens/SplashScreen';
import { showStartupErrorScreen } from '@presentation/screens/StartupErrorScreen';

async function loadProgress(): Promise<void> {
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
  await new LoadProgress({ events, session: new GameSession(events), repository }).execute();
}

async function bootstrap(root: HTMLElement): Promise<void> {
  try {
    if (new URLSearchParams(window.location.search).get('demo') === 'forest') {
      // Importação sob demanda: a página inicial não baixa o Three.js à toa.
      const { runDemo } = await import('@main/demo/runDemo');
      await runDemo(root);
      return;
    }
    await showSplashScreen(root, assetUrl('ui/logo.webp'));
    await loadProgress();
  } catch (error) {
    console.error('Falha ao iniciar o Jungle Quest:', error);
    showStartupErrorScreen(root, () => {
      window.location.reload();
    });
  }
}

// Sem #app no index.html, o body ainda permite mostrar a tela.
void bootstrap(document.getElementById('app') ?? document.body);
