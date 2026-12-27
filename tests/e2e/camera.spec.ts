import { expect, type Page, test } from '@playwright/test';
import { waitForLevel, waitFrames, watchProblems } from './game';

test.use({ viewport: { width: 640, height: 360 } });

/** Para onde a câmera olha, em radianos. Virar para a direita diminui. */
const yawOf = (page: Page) => page.evaluate(() => window.jungleQuest?.player?.yaw ?? NaN);

const placeOf = (page: Page) =>
  page.evaluate(() => {
    const { x = NaN, z = NaN } = window.jungleQuest?.player ?? {};
    return { x, z };
  });

for (const [left, right, forward, side] of [
  ['KeyQ', 'KeyE', 'KeyW', 'KeyA'],
  ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowLeft'],
] as const) {
  test(`só com o teclado: ${left} e ${right} olham em volta, e ${forward} com ${side} anda em curva`, async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const problems = watchProblems(page);
    await page.goto('/?teste=6');
    await expect(page.getByRole('button', { name: 'Jogar' })).toBeFocused();
    await page.keyboard.press('Enter');
    await waitForLevel(page);
    const start = await yawOf(page);

    await page.keyboard.down(right);
    await expect.poll(() => yawOf(page)).toBeLessThan(start - 0.5);
    await page.keyboard.up(right);
    await page.keyboard.down(left);
    await expect.poll(() => yawOf(page)).toBeGreaterThan(start);
    await page.keyboard.up(left);

    // Soltou as teclas: a câmera para.
    await waitFrames(page, 30);
    const still = await yawOf(page);
    await waitFrames(page, 30);
    expect(await yawOf(page)).toBeCloseTo(still);

    // Andando para a frente e para a esquerda, o ambiente acompanha a curva.
    const before = await placeOf(page);
    await page.keyboard.down(forward);
    await page.keyboard.down(side);
    await expect.poll(() => yawOf(page), { timeout: 20_000 }).toBeGreaterThan(still + 0.3);
    await page.keyboard.up(side);
    await page.keyboard.up(forward);
    const after = await placeOf(page);
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeGreaterThan(0.5);
    expect(problems).toEqual([]);
  });
}
