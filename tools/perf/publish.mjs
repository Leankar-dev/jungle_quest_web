import { mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'vite';
import { serve } from './serve.mjs';

const OTHER_FORMAT = /^audio\/(music|ambience)\/.*\.mp3$/;

/** Monta o jogo e o serve como o GitHub Pages. O service worker só existe na versão publicada. */
export async function publish() {
  const root = resolve(import.meta.dirname, '../..');
  const dist = await mkdtemp(join(tmpdir(), 'jungle-dist-'));
  // Vem antes de `dist`: um arquivo aqui faz o papel de uma publicação nova.
  const newer = await mkdtemp(join(tmpdir(), 'jungle-newer-'));
  await build({ root, logLevel: 'error', build: { outDir: dist, emptyOutDir: true } });
  const site = await serve([newer, dist]);
  return {
    url: site.url,
    requests: site.requests,
    /** Os arquivos de um mundo que o Chrome usa. */
    async filesOf(world) {
      const names = await readdir(dist, { recursive: true });
      const paths = names
        .map((name) => name.replaceAll('\\', '/'))
        .filter((path) => new RegExp(`[/_]${world}[/.]`).test(path) && !OTHER_FORMAT.test(path));
      const files = await Promise.all(
        paths.map(async (path) => ({ path, info: await stat(join(dist, path)) })),
      );
      return files.filter(({ info }) => info.isFile()).map(({ path, info }) => ({ path, bytes: info.size }));
    },
    async publishNewVersion() {
      // Uma mudança de verdade: outra página, e o sw.js com a marca nova dela, como faz o build.
      const page = await readFile(join(dist, 'index.html'), 'utf8');
      await writeFile(join(newer, 'index.html'), page.replace('<html ', '<html data-release="nova" '));
      const worker = await readFile(join(dist, 'sw.js'), 'utf8');
      const marked = worker.replace(
        /\{[^{}]*url[^{}]*index\.html[^{}]*\}/,
        `{url:"index.html",revision:"nova"}`,
      );
      if (marked === worker) throw new Error('index.html não está na lista do sw.js');
      await writeFile(join(newer, 'sw.js'), marked);
    },
    /** Tira do ar, como se a internet caísse. */
    disconnect: site.close,
    async close() {
      await site.close();
      await rm(dist, { recursive: true, force: true });
      await rm(newer, { recursive: true, force: true });
    },
  };
}
