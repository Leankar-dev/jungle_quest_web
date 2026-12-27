import { expect, test } from '@playwright/test';
import { waitForLevel, watchProblems } from './game';

test('um arquivo da fase falha: explica, deixa copiar os detalhes e tenta de novo', async ({
  page,
}) => {
  // Um lugar para onde copiar que funciona igual nos três navegadores.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: (text: string) => {
          document.documentElement.dataset.copied = text;
          return Promise.resolve();
        },
      },
    });
  });
  const model = '**/models/characters/explorer.glb';
  await page.route(model, (route) => route.abort());
  await page.goto('/?segredo=1');
  await page.getByRole('button', { name: 'Jogar' }).click();

  const alert = page.getByRole('alert').filter({ hasText: 'Não foi possível carregar a fase' });
  await expect(alert).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeFocused();
  await page.getByRole('button', { name: 'Copiar detalhes' }).click();
  await expect(page.getByText('Copiado. Nada foi enviado')).toBeVisible();
  const copied = await page.evaluate(() => document.documentElement.dataset.copied ?? '');
  expect(copied).toMatch(/^Jungle Quest \d+\.\d+\.\d+\nNavegador: /);
  expect(copied).toContain('explorer.glb');
  expect(copied).not.toMatch(/localhost|segredo/);

  await page.unroute(model);
  const problems = watchProblems(page);
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await waitForLevel(page);
  expect(problems).toEqual([]);
});

test('sem permissão para copiar, o texto aparece marcado', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
  });
  await page.route('**/main/game/Game.ts*', (route) => route.abort());
  await page.goto('/');
  await page.getByRole('button', { name: 'Jogar' }).click();
  await expect(page.getByRole('heading', { name: 'Não foi possível abrir o jogo' })).toBeVisible();
  await page.getByRole('button', { name: 'Copiar detalhes' }).click();
  await expect(page.getByText('aperte Ctrl+C')).toBeVisible();
  const selected = await page.evaluate(() => window.getSelection()?.toString() ?? '');
  expect(selected).toContain('Jungle Quest');
});

test('sem WebGL 2, a tela diz o que falta em vez de culpar a conexão', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Jogar' }).click();
  await expect(
    page.getByRole('heading', { name: 'Este navegador não mostra o jogo' }),
  ).toBeVisible();
  await expect(page.getByText('Placa de vídeo: sem WebGL 2')).toBeAttached();
});

test('um erro no meio da partida mostra a tela, em vez de congelar a imagem', async ({ page }) => {
  await page.goto('/?teste');
  await page.getByRole('button', { name: 'Jogar' }).click();
  await waitForLevel(page);
  await page.evaluate(() => {
    // O laço lê o controle a cada passo: é um jeito de quebrá-lo sem mexer no código do jogo.
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => {
        throw new Error('defeito de propósito');
      },
    });
  });
  await expect(page.getByRole('heading', { name: 'O jogo encontrou um problema' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Situação da partida' })).toBeHidden();
  await page.getByRole('button', { name: 'Recarregar' }).click();
  await expect(page.getByRole('button', { name: 'Jogar' })).toBeVisible();
});
