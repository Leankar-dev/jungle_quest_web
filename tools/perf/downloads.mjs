// npm run perf:downloads
// Abre a versão publicada como uma pessoa nova e soma o que sai do servidor até o menu, até a
// primeira fase e até o mundo inteiro estar guardado. Os outros mundos saem do tamanho dos arquivos.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { publish } from './publish.mjs';

const site = await publish();
// Perfil em disco, como o de uma pessoa: na janela anônima, arquivos grandes não ficam no cache.
const profile = await mkdtemp(join(tmpdir(), 'jungle-profile-'));
const browser = await chromium.launchPersistentContext(profile, {
  channel: 'chrome',
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
});
const rows = {};
const note = (name, requests) => {
  const bytes = requests.reduce((sum, request) => sum + request.bytes, 0);
  rows[name] = { arquivos: requests.length, MB: +(bytes / 1e6).toFixed(2) };
};
try {
  const page = await browser.newPage();
  // O instante exato em que o menu aparece, sem a demora de perguntar de fora.
  let atMenu = 0;
  await page.exposeFunction('menuIsReady', () => (atMenu ||= Date.now()));
  await page.addInitScript(() => {
    new MutationObserver((_, observer) => {
      if (!document.querySelector('.title__menu button')) return;
      observer.disconnect();
      window.menuIsReady();
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto(site.url);
  await page.getByRole('button', { name: 'Jogar' }).click();
  await page.locator('.hud').waitFor({ timeout: 40_000 });
  const atLevel = Date.now();
  let count = -1;
  while (count !== site.requests.length) {
    count = site.requests.length;
    await page.waitForTimeout(2500);
  }
  const done = site.requests.filter(({ bytes }) => bytes > 0);
  note('menu na tela', done.filter(({ end }) => end <= atMenu));
  note('primeira fase aberta', done.filter(({ end }) => end <= atLevel));
  note('floresta inteira guardada', done);
  const times = Map.groupBy(done.filter(({ status }) => status === 200), ({ path }) => path);
  const repeated = [...times].filter(([, list]) => list.length > 1);
  note('  repetidos', repeated.flatMap(([, list]) => list.slice(1)));
  for (const world of ['forest', 'desert', 'ice', 'volcano']) {
    const files = await site.filesOf(world);
    rows[`só de ${world}`] = {
      arquivos: files.length,
      MB: +(files.reduce((sum, { bytes }) => sum + bytes, 0) / 1e6).toFixed(2),
    };
  }
  console.table(rows);
  if (process.argv.includes('--list')) {
    for (const [path, list] of repeated) console.log(list.length, list[0].bytes, path);
    console.table(done.filter(({ start }) => start <= atMenu));
  }
} finally {
  await browser.close();
  await site.close();
  await rm(profile, { recursive: true, force: true });
}
