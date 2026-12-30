import { GameLoop } from '@application/loop/GameLoop';
import { type LevelId } from '@domain/shared/ids';
import { createAssetLoader } from '@infrastructure/rendering/assets/threeAssets';
import { ThreeRenderer } from '@infrastructure/rendering/ThreeRenderer';
import { BrowserFrameScheduler } from '@infrastructure/system/BrowserFrameScheduler';
import { assetUrl } from '@main/config';
import { createErrorScreen } from '@main/ui/createErrorScreen';
import { type Stage, type StageContext } from '@infrastructure/rendering/scene/Stage';
import { DevPanel } from '@presentation/dev/DevPanel';
import { LoadingScreen } from '@presentation/screens/LoadingScreen';
import { ScreenHost } from '@presentation/screens/Screen';

const DEMO_LEVEL: LevelId = 'forest-1';

export interface Demo {
  createStage(context: StageContext): Promise<Stage>;
  /** Chamado uma vez, com a tela já criada: hora de ligar controles e painéis. */
  connect?(root: HTMLElement, canvas: HTMLCanvasElement): void;
  /** Um passo fixo da simulação. */
  update?(deltaSeconds: number): void;
}

/** Cenas de demonstração, abertas com /?demo=nome. */
export async function runDemo(root: HTMLElement, demo: Demo): Promise<void> {
  const container = document.createElement('div');
  container.className = 'game-stage';
  root.replaceChildren(container);
  const overlay = document.createElement('div');
  root.append(overlay);
  const screens = new ScreenHost(overlay);

  const renderer: ThreeRenderer = new ThreeRenderer({
    container,
    assets: createAssetLoader(assetUrl, () => renderer.textureLimit),
    createStage: (_id, context) => demo.createStage(context),
    onError: showFailure,
  });

  const panel = new DevPanel(root, {
    quality: renderer.qualityLevel,
    onQuality: (level) => {
      renderer.setQuality(level);
    },
    onFeature: (feature, enabled) => {
      renderer.setFeature(feature, enabled);
    },
    onReload: () => void load(),
  });

  const loop = new GameLoop({
    scheduler: new BrowserFrameScheduler(),
    update: (deltaSeconds) => demo.update?.(deltaSeconds),
    render: (alpha) => {
      renderer.render(alpha);
      panel.frame(renderer.stats);
    },
  });

  async function load(): Promise<void> {
    loop.stop();
    panel.setBusy(true);
    const loading = new LoadingScreen();
    screens.show(loading);
    try {
      await renderer.loadLevel(DEMO_LEVEL, (fraction) => {
        loading.setProgress(fraction);
      });
      screens.clear();
      loop.start();
      panel.setBusy(false);
    } catch (error) {
      showFailure(error);
    }
  }

  function showFailure(error: unknown): void {
    console.error('Falha ao carregar a cena:', error);
    screens.show(createErrorScreen('loadError', error, () => void load()));
  }

  demo.connect?.(root, renderer.canvas);
  await load();
}
