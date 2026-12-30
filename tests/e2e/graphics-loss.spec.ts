import { expect, type Page, test } from '@playwright/test';
import { waitForLevel } from './game';

declare global {
  interface Window {
    /** Tira a placa de vídeo do jogo; com um prazo, devolve depois dele. */
    loseGraphics?: (returnsAfterMs: number | null) => void;
    /** Perde a placa sozinho, no meio do envio das imagens da próxima fase. */
    loseWhileLoading?: number | null;
  }
}

/** O que o iPhone faz com a página que gasta memória de vídeo demais. */
async function openGame(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const prototype = WebGL2RenderingContext.prototype;
    // O original é sempre chamado com o contexto certo, logo abaixo.
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const store = prototype.texStorage2D;
    let uploads = 0;
    prototype.texStorage2D = function (...args) {
      store.apply(this, args);
      window.loseGraphics = (returnsAfterMs) => {
        const extension = this.getExtension('WEBGL_lose_context');
        extension?.loseContext();
        if (returnsAfterMs === null) return;
        setTimeout(() => extension?.restoreContext(), returnsAfterMs);
      };
      if (window.loseWhileLoading === undefined || ++uploads < 30) return;
      const returnsAfterMs = window.loseWhileLoading;
      delete window.loseWhileLoading;
      document.documentElement.dataset.lost = 'true';
      window.loseGraphics(returnsAfterMs);
    };
  });
  await page.goto('/?teste');
  await expect(page.locator('html')).toHaveAttribute('data-backdrop', 'live', { timeout: 90_000 });
}

async function playAndLose(page: Page, returnsAfterMs: number | null): Promise<void> {
  await page.evaluate((delay) => {
    window.loseWhileLoading = delay;
  }, returnsAfterMs);
  await page.getByRole('button', { name: 'Jogar' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-lost', 'true', { timeout: 60_000 });
}

const lostScreen = (page: Page) =>
  page.getByRole('heading', { name: 'Faltou memória para a imagem' });

test('a placa some durante o carregamento e volta: a fase abre sozinha', async ({ page }) => {
  await openGame(page);
  await playAndLose(page, 500);
  await waitForLevel(page);
  await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toHaveCount(0);
});

test('a placa não volta: a tela diz a causa, e recarregar resolve', async ({ page }) => {
  await openGame(page);
  await playAndLose(page, null);
  await expect(lostScreen(page)).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Recarregar' }).click();
  await page.getByRole('button', { name: 'Jogar' }).click();
  await waitForLevel(page);
});

test('a placa some no meio da partida e não volta: avisa, em vez de congelar', async ({ page }) => {
  await openGame(page);
  await page.getByRole('button', { name: 'Jogar' }).click();
  await waitForLevel(page);
  await page.evaluate(() => window.loseGraphics?.(null));
  await expect(lostScreen(page)).toBeVisible({ timeout: 30_000 });
});
