import { expect, type Page, test } from '@playwright/test';

const BOSSES = [
  ['forest', 'Guardião Musgoso', 'Copa das Árvores'],
  ['desert', 'Colosso de Arenito', 'Corrida do Oásis'],
  ['ice', 'Titã Glacial', 'Descida Gelada'],
  ['volcano', 'Senhor do Magma', 'Coração da Montanha'],
] as const;
const STATS = ['geometries', 'textures', 'programs'] as const;

async function openGame(page: Page): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  await page.goto('/?dev&livre');
  await page.getByRole('button', { name: /^(Jogar|Continuar)$/ }).click();
  return problems;
}

async function enter(page: Page, world: string, level: string): Promise<void> {
  await page.locator(`button[data-world="${world}"]`).click();
  await page.getByRole('button', { name: new RegExp(level) }).click();
  await page.getByRole('button', { name: 'Jogar' }).click();
  await expect(page.getByRole('region', { name: 'Situação da partida' })).toBeVisible({
    timeout: 60_000,
  });
}

async function leave(page: Page): Promise<void> {
  await page.keyboard.press('KeyP');
  await page.getByRole('button', { name: 'Sair para o mapa' }).click();
}

test('os quatro chefes se apresentam, e as quatro especiais abrem', async ({ page }) => {
  test.setTimeout(180_000);
  const problems = await openGame(page);
  for (const [world, boss, special] of BOSSES) {
    await enter(page, world, boss);
    const skip = page.getByText('Pule para começar a luta', { exact: true });
    await expect(page.getByRole('meter', { name: `Vida de ${boss}` })).toBeVisible();
    await expect(skip).toBeVisible();
    await expect(async () => {
      await page.keyboard.press('Space');
      await expect(skip).toBeHidden({ timeout: 300 });
    }).toPass({ timeout: 10_000 });
    await leave(page);
    await enter(page, world, special);
    await expect(page.getByRole('meter')).toBeHidden();
    await leave(page);
  }
  expect(problems).toEqual([]);
});

test('voltar várias vezes à mesma luta não aumenta a memória de vídeo', async ({ page }) => {
  test.setTimeout(120_000);
  const problems = await openGame(page);
  const visits: string[][] = [];
  for (let visit = 0; visit < 4; visit++) {
    await enter(page, 'desert', 'Colosso de Arenito');
    // O painel atualiza a cada meio segundo, e o chefe leva 1,4 s para sair do chão.
    await page.waitForTimeout(3000);
    const memory: string[] = [];
    for (const stat of STATS) {
      memory.push(await page.locator(`.dev-panel [data-stat="${stat}"]`).innerText());
    }
    visits.push(memory);
    await leave(page);
  }
  expect(visits[3]).toEqual(visits[2]);
  expect(problems).toEqual([]);
});
