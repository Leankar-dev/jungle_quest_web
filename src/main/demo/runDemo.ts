import { GameLoop } from '@application/loop/GameLoop';
import { type LevelId } from '@domain/shared/ids';
import { createAssetLoader } from '@infrastructure/rendering/assets/threeAssets';
import { ThreeRenderer } from '@infrastructure/rendering/ThreeRenderer';
import { BrowserFrameScheduler } from '@infrastructure/system/BrowserFrameScheduler';
import { assetUrl } from '@main/config';
import { createForestDemo } from '@main/demo/forestDemo';
import { DevPanel } from '@presentation/dev/DevPanel';
import { LoadingScreen } from '@presentation/screens/LoadingScreen';
import { showLoadErrorScreen } from '@presentation/screens/LoadErrorScreen';

const DEMO_LEVEL: LevelId = 'forest-1';

/** Cena de demonstração em /?demo=forest. */
export async function runDemo(root: HTMLElement): Promise<void> {
  const container = document.createElement('div');
  container.className = 'game-stage';
  root.replaceChildren(container);
  const overlay = document.createElement('div');
  root.append(overlay);

  const renderer = new ThreeRenderer({
    container,
    assets: createAssetLoader(assetUrl),
    createStage: (_id, context) => createForestDemo(context),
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
    update: () => undefined,
    render: () => {
      renderer.render();
      panel.frame(renderer.stats);
    },
  });

  async function load(): Promise<void> {
    loop.stop();
    panel.setBusy(true);
    const loading = new LoadingScreen(overlay);
    try {
      await renderer.loadLevel(DEMO_LEVEL, (fraction) => {
        loading.setProgress(fraction);
      });
      overlay.replaceChildren();
      loop.start();
      panel.setBusy(false);
    } catch (error) {
      showFailure(error);
    }
  }

  function showFailure(error: unknown): void {
    console.error('Falha ao carregar a cena:', error);
    showLoadErrorScreen(overlay, () => void load());
  }

  await load();
}
