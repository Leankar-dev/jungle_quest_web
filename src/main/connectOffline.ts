import { worldOf } from '@domain/shared/ids';
import { OfflineClient } from '@infrastructure/offline/OfflineClient';
import { assetUrl } from '@main/config';
import { type GameServices } from '@main/game/GameServices';
import { showNotice } from '@presentation/components/Notice';
import { texts } from '@presentation/i18n/texts';

/** Guarda o jogo no aparelho e oferece a versão nova, mas nunca no meio de uma fase. */
export function connectOffline({ events, state }: GameServices): void {
  // Em desenvolvimento, arquivos guardados esconderiam cada mudança no código.
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  let isUpdateReady = false;
  let closeNotice: (() => void) | null = null;
  const canInterrupt = () => state.current === 'menu' || state.current === 'map';

  const client = new OfflineClient(navigator.serviceWorker, () => {
    isUpdateReady = true;
    offerUpdate();
  });
  const offerUpdate = () => {
    if (!isUpdateReady || closeNotice || !canInterrupt()) return;
    closeNotice = showNotice(document.body, texts.update.ready, {
      label: texts.update.install,
      onClick: () => {
        client.update();
      },
    });
  };

  events.on('GameStateChanged', ({ to }) => {
    if (canInterrupt()) offerUpdate();
    else {
      closeNotice?.();
      closeNotice = null;
    }
    if (to === 'map') client.checkForUpdate();
  });
  events.on('LevelStarted', ({ levelId }) => {
    void client.keepWorld(worldOf(levelId));
  });
  client.register(assetUrl('sw.js')).catch((error: unknown) => {
    // Sem ele o jogo funciona igual, só que sempre pela internet.
    console.warn('O modo sem internet não ficou disponível:', error);
  });
}
