import { expect, test } from '@playwright/test';
import { publish } from '../../tools/perf/publish.mjs';
import { waitForLevel, watchProblems } from './game';

/** O que só existe na versão montada: política de segurança, página 404 e avisos de licença. */
let site: Awaited<ReturnType<typeof publish>>;

test.beforeAll(async () => {
  site = await publish();
});

test.afterAll(async () => {
  await site.close();
});

test('a política de segurança deixa jogar e barra o que não é do jogo', async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', ({ violatedDirective, blockedURI }) => {
      document.documentElement.dataset.violation = `${violatedDirective} ${blockedURI}`;
    });
  });
  const problems = watchProblems(page);
  await page.goto(site.url);
  await page.getByRole('button', { name: 'Jogar' }).click();
  await waitForLevel(page);
  // O relógio anda: a física, que é WebAssembly, carregou.
  await expect(page.locator('.hud__time')).toHaveText(/0:0[1-9]/, { timeout: 30_000 });
  await expect(page.locator('html')).not.toHaveAttribute('data-violation');
  expect(problems).toEqual([]);

  await page.evaluate(() => {
    const script = document.createElement('script');
    script.textContent = 'document.documentElement.dataset.hacked = "sim"';
    document.body.append(script);
  });
  await expect(page.locator('html')).toHaveAttribute('data-violation', /script-src/);
  await expect(page.locator('html')).not.toHaveAttribute('data-hacked');
  const outside = await page.evaluate(() =>
    fetch('https://example.com/').then(
      () => 'saiu',
      () => 'barrado',
    ),
  );
  expect(outside).toBe('barrado');
});

test('endereço que não existe: a página 404 leva ao jogo', async ({ page }) => {
  const response = await page.goto(`${site.url}/pasta/que/nao-existe`);
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('img', { name: 'Jungle Quest' })).toBeVisible();
  await page.getByRole('link', { name: 'Ir para o jogo' }).click();
  await expect(page.getByRole('button', { name: 'Jogar' })).toBeVisible();
});

test('as licenças abrem pelos créditos, também com o modo sem internet ligado', async ({
  page,
}) => {
  await page.goto(site.url);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.getByRole('button', { name: 'Créditos' }).click();
  for (const [link, text] of [
    [/bibliotecas/, 'Permission is hereby granted'],
    [/Licença de Microsoft Rocketbox/, 'MIT License'],
    [/Licença de Cinzel/, 'SIL OPEN FONT LICENSE'],
    [/Licença de Barlow/, 'SIL OPEN FONT LICENSE'],
  ] as const) {
    const href = await page.getByRole('link', { name: link }).getAttribute('href');
    const body = await page.evaluate(
      (address) => fetch(address).then((response) => response.text()),
      href ?? '',
    );
    expect(body).toContain(text);
  }
  // Aberto em uma aba, e não só baixado: já respondeu com a página do jogo.
  await page.goto(`${site.url}/licenses.txt`);
  await expect(page.locator('body')).toContainText('Permission is hereby granted');
});

test('os buscadores acham o mapa do site, com o mesmo endereço da página', async ({
  page,
  request,
}) => {
  const robots = await (await request.get(`${site.url}/robots.txt`)).text();
  const [, sitemapUrl = ''] = /^Sitemap: (.+)$/m.exec(robots) ?? [];
  const sitemap = await request.get(site.url + new URL(sitemapUrl).pathname);
  expect(sitemap.ok()).toBe(true);
  await page.goto(site.url);
  const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
  expect(await sitemap.text()).toContain(`<loc>${canonical ?? 'sem canonical'}</loc>`);
});
