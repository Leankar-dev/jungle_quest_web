import { DevPanel } from '@presentation/dev/DevPanel';
import { type LevelWorld } from './LevelWorld';

/** F3 liga e desliga a vista de colisores, golpes e visão dos inimigos. */
export function listenForDebugKey(world: LevelWorld): void {
  window.addEventListener('keydown', (event) => {
    if (event.code !== 'F3') return;
    // No navegador, F3 abriria a busca na página.
    event.preventDefault();
    if (!event.repeat) world.debug = !world.debug;
  });
}

/** Números de desempenho durante a fase: abra com /?dev (só em desenvolvimento). */
export function createDevPanel(root: HTMLElement, { renderer }: LevelWorld): DevPanel | null {
  if (!import.meta.env.DEV || !new URLSearchParams(window.location.search).has('dev')) return null;
  const panel = new DevPanel(root, {
    quality: renderer.qualityLevel,
    onQuality: (level) => {
      renderer.setQuality(level);
    },
    onFeature: (feature, enabled) => {
      renderer.setFeature(feature, enabled);
    },
    onReload: () => undefined,
  });
  panel.setBusy(false);
  return panel;
}
