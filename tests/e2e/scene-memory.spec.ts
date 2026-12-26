import { expect, type Page, test } from '@playwright/test';

const panel = '.dev-panel[data-busy="false"]';

async function readMemory(page: Page) {
  const read = async (stat: string) => {
    const value = page.locator(`${panel} [data-stat="${stat}"]`);
    await expect(value).toHaveText(/\d/, { timeout: 40_000 });
    return Number((await value.innerText()).replace(/\D/g, ''));
  };
  return {
    geometries: await read('geometries'),
    textures: await read('textures'),
    programs: await read('programs'),
  };
}

test('entrar e sair de uma fase 6 vezes não aumenta a memória de vídeo', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });

  await page.goto('/?dev');
  await page.getByRole('button', { name: 'Jogar' }).click();
  let first: Awaited<ReturnType<typeof readMemory>> | null = null;
  for (let visit = 0; visit < 6; visit++) {
    // A primeira vez já começa a fase; depois, é pelo mapa.
    if (visit > 0) await page.getByRole('button', { name: 'Jogar' }).click();
    await expect(page.getByRole('region', { name: 'Situação da partida' })).toBeVisible({
      timeout: 40_000,
    });
    // O painel atualiza a cada meio segundo: espera os números desta visita.
    await page.waitForTimeout(1500);
    const memory = await readMemory(page);
    first ??= memory;
    expect(memory).toEqual(first);
    await page.keyboard.press('KeyP');
    await page.getByRole('button', { name: 'Sair para o mapa' }).click();
  }
  expect(problems).toEqual([]);
});

for (const demo of ['forest', 'player']) {
  test(`${demo}: trocar de cena 10 vezes não aumenta a memória de vídeo`, async ({ page }) => {
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(message.text());
    });

    await page.goto(`/?demo=${demo}`);
    const first = await readMemory(page);
    for (let i = 0; i < 10; i++) {
      await page.getByRole('button', { name: 'Trocar de cena' }).click();
      expect(await readMemory(page)).toEqual(first);
    }
    expect(problems).toEqual([]);
  });
}
