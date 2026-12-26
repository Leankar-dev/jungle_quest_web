import { expect, type Page, test } from '@playwright/test';
import { publish } from '../../tools/perf/publish.mjs';

/** O service worker só existe na versão publicada: estes testes montam e servem uma. */
let site: Awaited<ReturnType<typeof publish>>;

test.beforeEach(async () => {
  site = await publish();
});

test.afterEach(async () => {
  await site.close();
});

const savedFiles = (page: Page) =>
  page.evaluate(async () => {
    const cache = await caches.open('jungle-quest');
    return (await cache.keys()).map(({ url }) => new URL(url).pathname.slice(1));
  });

async function startLevel(page: Page) {
  await page.getByRole('button', { name: 'Jogar' }).click();
  await expect(page.getByRole('region', { name: 'Situação da partida' })).toBeVisible({
    timeout: 40_000,
  });
}

test('depois da primeira visita ao mundo, joga com o servidor desligado', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  await page.goto(site.url);
  await expect(page.getByRole('button', { name: 'Jogar' })).toBeFocused();
  await startLevel(page);

  const forest = (await site.filesOf('forest')).map(({ path }) => path);
  expect(forest.length).toBeGreaterThan(15);
  await expect
    .poll(
      async () => {
        const saved = new Set(await savedFiles(page));
        return forest.filter((path) => !saved.has(path));
      },
      { timeout: 40_000 },
    )
    .toEqual([]);

  await site.disconnect();
  await page.goto(site.url);
  await startLevel(page);
  await page.waitForTimeout(1500);
  expect(problems).toEqual([]);
});

test('a versão nova é oferecida no menu, some durante a fase e troca ao aceitar', async ({
  page,
}) => {
  await page.goto(site.url);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await expect(page.getByText('versão nova')).toBeHidden();

  await site.publishNewVersion();
  await page.reload();
  const notice = page.getByText('Há uma versão nova do jogo');
  await expect(notice).toBeVisible({ timeout: 20_000 });
  await startLevel(page);
  await expect(notice).toBeHidden();
  await page.keyboard.press('KeyP');
  await expect(notice).toBeHidden();
  await page.getByRole('button', { name: 'Sair para o mapa' }).click();
  await expect(notice).toBeVisible();

  const reloaded = page.waitForEvent('load');
  await page.getByRole('button', { name: 'Atualizar' }).click();
  await reloaded;
  await expect(page.getByRole('button', { name: /Jogar|Continuar/ })).toBeVisible();
  await expect(notice).toBeHidden();
});
