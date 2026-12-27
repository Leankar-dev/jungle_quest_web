import { expect, type Page } from '@playwright/test';

/** O Firefox avisa assim de cada imagem que ainda abria quando a página foi recarregada. */
const LEFT_PAGE = 'InvalidStateError: Navigated away from page';

/** Erros da página. No fim do teste, a lista precisa estar vazia. */
export function watchProblems(page: Page): string[] {
  const problems: string[] = [];
  const add = (text: string) => {
    if (!text.includes(LEFT_PAGE)) problems.push(text);
  };
  page.on('pageerror', (error) => {
    add(error.message);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') add(message.text());
  });
  return problems;
}

/** Sem placa de vídeo, montar a primeira cena leva bem mais que em um computador comum. */
const LOAD_TIMEOUT = 90_000;

export async function waitForLevel(page: Page): Promise<void> {
  await expect(page.getByRole('region', { name: 'Situação da partida' })).toBeVisible({
    timeout: LOAD_TIMEOUT,
  });
}

/** Espera a cena desenhar mais tantos quadros. A página precisa estar aberta com /?teste. */
export async function waitFrames(page: Page, count: number): Promise<void> {
  const target = await page.evaluate((more) => (window.jungleQuest?.frames ?? 0) + more, count);
  await page.waitForFunction((frames) => (window.jungleQuest?.frames ?? 0) >= frames, target, {
    timeout: LOAD_TIMEOUT,
  });
}
