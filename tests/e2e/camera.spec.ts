import { expect, type Page, test } from '@playwright/test';
import { waitForLevel, waitFrames, watchProblems } from './game';

test.use({ viewport: { width: 640, height: 360 } });

/** Para onde a câmera olha, em radianos. Virar para a direita diminui. */
const yawOf = (page: Page) => page.evaluate(() => window.jungleQuest?.player?.yaw ?? NaN);

test('só com o teclado: Q e E olham em volta, e andar para o lado vira a câmera', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const problems = watchProblems(page);
  await page.goto('/?teste=6');
  await expect(page.getByRole('button', { name: 'Jogar' })).toBeFocused();
  await page.keyboard.press('Enter');
  await waitForLevel(page);
  const start = await yawOf(page);

  await page.keyboard.down('KeyE');
  await expect.poll(() => yawOf(page)).toBeLessThan(start - 0.5);
  await page.keyboard.up('KeyE');
  await page.keyboard.down('KeyQ');
  await expect.poll(() => yawOf(page)).toBeGreaterThan(start);
  await page.keyboard.up('KeyQ');

  // Soltou as teclas: a câmera para.
  await waitFrames(page, 30);
  const still = await yawOf(page);
  await waitFrames(page, 30);
  expect(await yawOf(page)).toBeCloseTo(still);

  // Andando para a frente e para a esquerda, o ambiente acompanha a curva.
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyA');
  await expect.poll(() => yawOf(page), { timeout: 20_000 }).toBeGreaterThan(still + 0.3);
  await page.keyboard.up('KeyA');
  await page.keyboard.up('KeyW');
  expect(problems).toEqual([]);
});
