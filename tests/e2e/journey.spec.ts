import { expect, test } from '@playwright/test';
import forest1 from '@infrastructure/levels/data/forest-1.json' with { type: 'json' };
import { parseLevel } from '@infrastructure/levels/parseLevel';
import { FOREST_1 } from '../doubles/forestRoutes';
import { waitForLevel, watchProblems } from './game';
import { KeyboardPilot } from './KeyboardPilot';

test.use({ viewport: { width: 640, height: 360 } });

test('primeira visita: joga a forest-1 no teclado, vence, e as estrelas continuam depois', async ({
  page,
}) => {
  test.setTimeout(480_000);
  const problems = watchProblems(page);
  const level = parseLevel(forest1);
  if (!level.ok) throw new Error('forest-1 inválida');

  // Desenhar um a cada seis quadros deixa a partida andar também sem placa de vídeo.
  await page.goto('/?teste=6');
  // Quem nunca jogou vê "Jogar", e não "Continuar", e cai direto na primeira fase.
  await expect(page.getByRole('button', { name: 'Jogar' })).toBeFocused();
  await page.keyboard.press('Enter');
  await waitForLevel(page);
  await new KeyboardPilot(page, level.value).follow(FOREST_1);

  await expect(page.getByRole('heading', { name: 'Fase concluída' })).toBeVisible({
    timeout: 30_000,
  });
  const won = await page.locator('main').innerText();
  expect(won).toContain('Primeiros Passos');

  await page.reload();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Mapa' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: /Primeiros Passos.*[1-3] de 3 estrelas/ }),
  ).toBeVisible();
  // A fase seguinte abriu.
  await page.getByRole('button', { name: /Ruínas Cobertas/ }).click();
  await expect(page.getByRole('button', { name: 'Jogar' })).toBeEnabled();
  expect(problems).toEqual([]);
});
