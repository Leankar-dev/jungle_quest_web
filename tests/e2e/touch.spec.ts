import { type CDPSession, expect, type Page, test } from '@playwright/test';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });

interface Finger {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

/** Vários dedos de uma vez. O Playwright só sabe tocar com um. */
async function touch(session: CDPSession, type: 'Start' | 'Move' | 'End', fingers: Finger[]) {
  await session.send('Input.dispatchTouchEvent', { type: `touch${type}`, touchPoints: fingers });
}

async function startLevel(page: Page) {
  await page.getByRole('button', { name: 'Jogar' }).tap();
  await expect(page.getByRole('region', { name: 'Situação da partida' })).toBeVisible({
    timeout: 40_000,
  });
}

test('dois polegares: anda, dispara, pula e pausa', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  await page.goto('/');
  await startLevel(page);

  for (const name of ['Pular', 'Atacar', 'Pausar']) {
    const box = await page.getByRole('button', { name }).boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(56);
    expect(box?.height).toBeGreaterThanOrEqual(56);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(844);
  }

  const session = await page.context().newCDPSession(page);
  const stick = page.locator('.touch__stick');
  const jump = page.getByRole('button', { name: 'Pular' });
  await expect(stick).toBeHidden();
  await touch(session, 'Start', [{ id: 1, x: 150, y: 250 }]);
  await expect(stick).toBeVisible();
  const born = await stick.boundingBox();
  expect(born && [born.x + born.width / 2, born.y + born.height / 2]).toEqual([150, 250]);

  await touch(session, 'Move', [{ id: 1, x: 150, y: 215 }]);
  await expect(stick).not.toHaveClass(/is-sprinting/);
  await touch(session, 'Move', [{ id: 1, x: 150, y: 170 }]);
  await expect(stick).toHaveClass(/is-sprinting/);

  // O segundo dedo pula sem soltar o primeiro.
  const thumb = { id: 2, x: 770, y: 330 };
  await touch(session, 'Start', [{ id: 1, x: 150, y: 170 }, thumb]);
  await expect(jump).toHaveClass(/is-pressed/);
  await expect(stick).toBeVisible();
  // Aqui a lista é a de quem sai, e não a de quem fica.
  await touch(session, 'End', [thumb]);
  await expect(jump).not.toHaveClass(/is-pressed/);
  // Andando reto, o explorador pega o primeiro fragmento.
  await expect(page.locator('.hud')).toContainText(/[1-9]\d*\/20/);
  await touch(session, 'End', [{ id: 1, x: 150, y: 170 }]);
  await expect(stick).toBeHidden();

  await page.getByRole('button', { name: 'Pausar' }).tap();
  await expect(page.locator('dialog')).toContainText('Chegue ao portal');
  await expect(page.locator('.touch')).toBeHidden();
  await page.getByRole('button', { name: 'Continuar' }).tap();
  await expect(page.locator('.touch')).toBeVisible();

  await page.screenshot({ path: 'test-results/touch-game.png' });
  await expect(page.getByText('Gire o aparelho')).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByText('Gire o aparelho')).toBeVisible();
  await page.screenshot({ path: 'test-results/touch-portrait.png' });
  expect(problems).toEqual([]);
});

test('a assistência vale na tentativa seguinte', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Opções' }).tap();
  await page.getByRole('switch', { name: /Mais corações/ }).tap();
  await page.getByRole('button', { name: 'Fechar' }).tap();
  await startLevel(page);
  await expect(page.locator('.hud__hearts img')).toHaveCount(5);
  await page.screenshot({ path: 'test-results/touch.png' });
});

test('no celular, as texturas cabem na memória de vídeo que o iOS permite', async ({ page }) => {
  await page.addInitScript(() => {
    const prototype = WebGL2RenderingContext.prototype;
    // O original é sempre chamado com o contexto certo, logo abaixo.
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const store = prototype.texStorage2D;
    prototype.texStorage2D = function (target, levels, format, width, height) {
      store.call(this, target, levels, format, width, height);
      const { dataset } = document.documentElement;
      // Só as imagens dos arquivos: o céu e os alvos de desenho têm outros formatos ou proporções.
      const isImage = format === this.RGBA8 || format === this.SRGB8_ALPHA8;
      if (!isImage || levels === 1 || width !== height) return;
      dataset.largest = String(Math.max(width, Number(dataset.largest ?? 0)));
    };
  });
  await page.goto('/');
  await startLevel(page);
  await expect(page.locator('html')).toHaveAttribute('data-largest', '512');
});
