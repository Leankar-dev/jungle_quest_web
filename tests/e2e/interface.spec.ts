import { expect, type Page, test } from '@playwright/test';

const problems: string[] = [];

test.beforeEach(async ({ page }) => {
  problems.length = 0;
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Jogar' })).toBeFocused();
});
test.afterEach(() => {
  expect(problems).toEqual([]);
});

/** Desce com a seta até o botão pedido. */
async function arrowTo(page: Page, name: string, key = 'ArrowDown') {
  const button = page.getByRole('button', { name });
  for (let i = 0; i < 30; i++) {
    if (await button.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press(key);
  }
  await expect(button).toBeFocused();
}

async function startLevel(page: Page) {
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Situação da partida' })).toBeVisible({
    timeout: 40_000,
  });
}

test('só com o teclado: joga, pausa, recomeça, vai ao mapa e volta', async ({ page }) => {
  await startLevel(page);
  await page.keyboard.press('KeyP');
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeFocused();
  await expect(page.locator('dialog')).toContainText('Chegue ao portal');

  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).toHaveCount(0);
  await page.keyboard.press('KeyP');
  await arrowTo(page, 'Recomeçar a fase');
  await startLevel(page);
  await expect(page.locator('.hud__time')).toHaveText(/0:0[0-2]/);

  await page.keyboard.press('KeyP');
  await arrowTo(page, 'Sair para o mapa');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Mapa' })).toBeVisible();

  await page.getByRole('button', { name: /Copa das Árvores/ }).focus();
  await expect(page.getByText('Faltam 6 estrelas nas fases 1, 2 e 3')).toBeVisible();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(page.getByText('Conclua Primeiros Passos para abrir.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Jogar' })).toBeFocused();
});

test('a janela prende o foco e o devolve ao fechar', async ({ page }) => {
  await arrowTo(page, 'Opções');
  await page.keyboard.press('Enter');
  const inWindow = () => page.evaluate(() => document.activeElement?.closest('dialog') !== null);
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    // Entre a última e a primeira parada, o foco passa pela barra do navegador (body).
    if (await page.evaluate(() => document.activeElement !== document.body)) {
      expect(await inWindow()).toBe(true);
    }
  }
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Opções' })).toBeFocused();
});

test('no menu, a seta para baixo passa por todos os campos', async ({ page }) => {
  await page.getByRole('button', { name: 'Opções' }).click();
  await expect(page.getByRole('button', { name: 'Fechar' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: 'Automático' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: '100%' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('button', { name: 'Entrar em tela cheia' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByLabel('Música')).toBeFocused();
});

test('as opções valem na hora e continuam depois de recarregar', async ({ page }) => {
  await page.getByRole('button', { name: 'Opções' }).click();
  const rootSize = () =>
    page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  const before = await rootSize();
  await page.getByRole('radio', { name: '150%' }).check();
  expect(await rootSize()).toBeCloseTo(before * 1.5);
  await page.getByLabel('Menos movimento').check();
  await page.getByLabel('Efeitos').press('Home');
  await page.getByRole('button', { name: /^Pular/ }).click();
  await page.keyboard.press('KeyK');
  await expect(page.getByRole('status').filter({ hasText: 'Pular agora é K.' })).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'Opções' }).click();
  await expect(page.getByRole('radio', { name: '150%' })).toBeChecked();
  await expect(page.getByLabel('Menos movimento')).toBeChecked();
  await expect(page.getByLabel('Efeitos')).toHaveValue('0');
  await expect(page.getByRole('button', { name: /^Pular: K/ })).toBeVisible();
  expect(await rootSize()).toBeCloseTo(before * 1.5);
});

test('trocar de aba pausa', async ({ page }) => {
  await startLevel(page);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByRole('heading', { name: 'Pausa' })).toBeVisible();
});

test('"reduzir movimento" do sistema para a floresta e as animações', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
  await page.getByRole('button', { name: 'Créditos' }).click();
  const duration = await page
    .locator('dialog')
    .evaluate((dialog) => getComputedStyle(dialog).animationDuration);
  expect(parseFloat(duration)).toBe(0);
});

test('a abertura aparece sem esperar o motor 3D', async ({ page }) => {
  await page.route('**/*', (route) =>
    /three|rapier|Game\.ts/.test(route.request().url()) ? route.abort() : route.continue(),
  );
  await page.reload();
  await expect(page.getByRole('button', { name: 'Jogar' })).toBeFocused();
  await page.getByRole('button', { name: 'Créditos' }).click();
  await expect(page.getByRole('link', { name: 'Poly Haven' })).toBeVisible();
  // Os avisos de rede são o próprio assunto deste teste.
  problems.length = 0;
});
