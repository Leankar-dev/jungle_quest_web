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
