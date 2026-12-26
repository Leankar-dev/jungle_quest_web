import { expect, test } from '@playwright/test';

const WORLDS = [
  ['forest', 'Primeiros Passos'],
  ['desert', 'Mar de Dunas'],
  ['ice', 'Lago Congelado'],
  ['volcano', 'Trilha de Cinzas'],
] as const;
const STATS = ['geometries', 'textures', 'programs'] as const;

test('alternar entre os quatro mundos não aumenta a memória de vídeo', async ({ page }) => {
  test.setTimeout(240_000);
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });

  await page.goto('/?dev&livre');
  await page.getByRole('button', { name: /^(Jogar|Continuar)$/ }).click();
  // O Three.js guarda alguns shaders de sombra para reaproveitar, então a primeira volta ainda enche
  // esse cache. Vazamento é o que continua crescendo depois dela.
  const settled = new Map<string, string[]>();
  for (let round = 0; round < 3; round++) {
    for (const [world, level] of WORLDS) {
      await page.locator(`button[data-world="${world}"]`).click();
      await page.getByRole('button', { name: new RegExp(level) }).click();
      await page.getByRole('button', { name: 'Jogar' }).click();
      await expect(page.getByRole('region', { name: 'Situação da partida' })).toBeVisible({
        timeout: 60_000,
      });
      // O painel atualiza a cada meio segundo: espera os números desta visita.
      await page.waitForTimeout(1500);
      const memory: string[] = [];
      for (const stat of STATS) {
        memory.push(await page.locator(`.dev-panel [data-stat="${stat}"]`).innerText());
      }
      if (round < 2) settled.set(world, memory);
      else expect(memory, world).toEqual(settled.get(world));
      await page.keyboard.press('KeyP');
      await page.getByRole('button', { name: 'Sair para o mapa' }).click();
    }
  }
  expect(problems).toEqual([]);
});
