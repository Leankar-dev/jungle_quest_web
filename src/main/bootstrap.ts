import '@presentation/styles/fonts.css';
import '@presentation/styles/tokens.css';
import '@presentation/styles/base.css';
import '@presentation/styles/components.css';
import '@presentation/styles/screens.css';
import '@presentation/styles/hud.css';
import '@presentation/styles/touch.css';
import '@presentation/styles/dev.css';

import { EventBus } from '@application/events/EventBus';
import { type GameEventMap } from '@application/events/GameEvent';
import { SettingsStore } from '@application/settings/SettingsStore';
import { GameSession } from '@application/systems/GameSession';
import { GameStateMachine } from '@application/systems/GameStateMachine';
import { LoadProgress } from '@application/use-cases/LoadProgress';
import { IndexedDbProgressRepository } from '@infrastructure/persistence/IndexedDbProgressRepository';
import { LocalSettingsRepository } from '@infrastructure/persistence/LocalSettingsRepository';
import { MemoryProgressRepository } from '@infrastructure/persistence/MemoryProgressRepository';
import { ResilientProgressRepository } from '@infrastructure/persistence/ResilientProgressRepository';
import { SystemClock } from '@infrastructure/system/SystemClock';
import { assetUrl } from '@main/config';
// `import type`, e não `{ type Game }`: esse ainda carregaria o módulo, e o Three.js com ele.
import type { Game } from '@main/game/Game';
import { connectOffline } from '@main/connectOffline';
import { createFreePlay } from '@main/freePlay';
import { type GameServices } from '@main/game/GameServices';
import { createErrorScreen } from '@main/ui/createErrorScreen';
import { GameUi } from '@main/ui/GameUi';
import { showNotice } from '@presentation/components/Notice';
import { texts } from '@presentation/i18n/texts';
import { TitleScreen } from '@presentation/screens/TitleScreen';

function createServices(): GameServices {
  const events = new EventBus<GameEventMap>((error, event) => {
    console.error(`Falha ao reagir a ${event.type}:`, error);
  });
  events.on('SaveWarning', ({ reason }) => {
    showNotice(document.body, texts.save[reason]);
  });
  events.on('SaveFailed', ({ cause }) => {
    console.error('Falha ao salvar o progresso:', cause);
    showNotice(document.body, texts.save.failed);
  });

  return {
    events,
    session: new GameSession(events),
    state: new GameStateMachine(events),
    repository:
      createFreePlay() ??
      new ResilientProgressRepository(
        new IndexedDbProgressRepository(() => window.indexedDB, new SystemClock()),
        new MemoryProgressRepository(),
        (cause) => {
          console.warn('Sem armazenamento; usando a memória:', cause);
        },
      ),
    settings: new SettingsStore(new LocalSettingsRepository(() => window.localStorage), (cause) => {
      console.warn('As opções valem só até fechar a página:', cause);
    }),
  };
}

/** Cenas para quem desenvolve. Na versão publicada, a condição é falsa e elas nem são montadas. */
const DEMOS: ReadonlyMap<string, (root: HTMLElement) => Promise<void>> = new Map(
  !import.meta.env.DEV
    ? []
    : [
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
      ],
);

function reportStartupError(root: HTMLElement, error: unknown): void {
  console.error('Falha ao iniciar o Jungle Quest:', error);
  root.replaceChildren();
  createErrorScreen('startupError', error, () => {
    window.location.reload();
  }).mount(root);
}

async function openGame(root: HTMLElement): Promise<void> {
  const services = createServices();
  const { events, session, state } = services;
  const ui = new GameUi(root, services);
  const first = new TitleScreen(assetUrl);
  ui.screens.show(first);
  await Promise.all([first.whenLogoReady(), new LoadProgress(services).execute()]);

  /** Three.js, Rapier e as fases descem com o menu já na tela. */
  let game: Promise<Game> | null = null;
  const loadGame = () =>
    (game ??= import('@main/game/Game').then((module) => new module.Game(services, ui)));
  const play = async () => {
    try {
      const loaded = await loadGame();
      // Quem está começando vai direto para a primeira fase, sem parar no mapa.
      if (session.progress.completedLevels > 0) state.moveTo('map');
      else await loaded.play('forest-1');
    } catch (error) {
      reportStartupError(root, error);
    }
  };
  const showMenu = (screen: TitleScreen) => {
    screen.showMenu({
      hasProgress: session.progress.completedLevels > 0,
      onPlay: () => void play(),
      onAchievements: ui.openAchievements,
      onOptions: ui.openOptions,
      onCredits: ui.openCredits,
    });
  };
  const showTitle = () => {
    const screen = new TitleScreen(assetUrl);
    ui.screens.show(screen);
    showMenu(screen);
  };

  connectOffline(services);
  showMenu(first);
  state.moveTo('menu');
  events.on('GameStateChanged', ({ to }) => {
    if (to === 'menu') showTitle();
  });
  events.on('ProgressReset', () => {
    if (state.current === 'menu') showTitle();
  });
  loadGame().catch((error: unknown) => {
    // Só avisa: o botão Jogar mostra a tela de erro, e o menu continua funcionando.
    console.error('O jogo não terminou de carregar:', error);
  });
}

async function bootstrap(root: HTMLElement): Promise<void> {
  try {
    const demo = DEMOS.get(new URLSearchParams(window.location.search).get('demo') ?? '');
    await (demo ?? openGame)(root);
  } catch (error) {
    reportStartupError(root, error);
  }
}

// Sem #app no index.html, o body ainda permite mostrar a tela.
void bootstrap(document.getElementById('app') ?? document.body);
