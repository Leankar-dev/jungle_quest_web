import '@presentation/styles/fonts.css';
import '@presentation/styles/base.css';

import { assetUrl } from '@main/config';
import { showSplashScreen } from '@presentation/screens/SplashScreen';
import { showStartupErrorScreen } from '@presentation/screens/StartupErrorScreen';

async function bootstrap(root: HTMLElement): Promise<void> {
  try {
    await showSplashScreen(root, assetUrl('ui/logo.webp'));
  } catch (error) {
    console.error('Falha ao iniciar o Jungle Quest:', error);
    showStartupErrorScreen(root, () => {
      window.location.reload();
    });
  }
}

// Sem #app no index.html, o body ainda permite mostrar a tela.
void bootstrap(document.getElementById('app') ?? document.body);
