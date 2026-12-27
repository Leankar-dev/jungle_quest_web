import { expect, type Page, test } from '@playwright/test';

/**
 * Compara as telas de interface com uma imagem guardada. Roda só no contêiner dos testes, em que as
 * letras são desenhadas sempre igual. As cenas 3D ficam de fora: mudam conforme a placa de vídeo.
 */
test.use({ deviceScaleFactor: 1 });

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

/** Sem o motor 3D, o fundo da abertura é o de CSS, sempre o mesmo. */
async function openTitle(page: Page): Promise<void> {
  await page.route('**/main/game/Game.ts*', (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Jogar' })).toBeFocused();
}

async function compare(page: Page, name: string): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await expect(page).toHaveScreenshot(`${name}.png`, { maxDiffPixelRatio: 0.005 });
}

test('abertura', async ({ page }) => {
  await openTitle(page);
  await compare(page, 'title');
});

for (const [name, button] of [
  ['options', 'Opções'],
  ['achievements', 'Conquistas'],
  ['credits', 'Créditos'],
] as const) {
  test(`janela: ${button}`, async ({ page }) => {
    await openTitle(page);
    await page.getByRole('button', { name: button }).click();
    await expect(page.locator('dialog')).toBeVisible();
    await compare(page, name);
  });
}

test('erro ao abrir', async ({ page }) => {
  await openTitle(page);
  await page.getByRole('button', { name: 'Jogar' }).click();
  await expect(page.getByRole('button', { name: 'Copiar detalhes' })).toBeVisible();
  await compare(page, 'error');
});

test('mapa', async ({ page }) => {
  await page.goto('/?livre');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Mapa' })).toBeVisible({ timeout: 60_000 });
  await compare(page, 'map');
});

test('página não encontrada', async ({ page }) => {
  await page.goto('/404.html');
  await expect(page.getByRole('link', { name: 'Ir para o jogo' })).toBeVisible();
  await compare(page, 'not-found');
});
