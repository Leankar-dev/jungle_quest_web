// npm run perf -- [--quality=medium] [--worlds=forest,ice] [--size=1920x1080] [--laps=1]
//                 [--compare=pasta]  mede outra montagem alternada com a atual
//                 [--keep=pasta]     guarda a montagem de agora, para comparar depois
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { build } from 'vite';
import { serve } from './serve.mjs';

const { values } = parseArgs({
  options: {
    quality: { type: 'string', default: 'medium' },
    worlds: { type: 'string', default: 'forest,desert,ice,volcano' },
    size: { type: 'string', default: '1920x1080' },
    laps: { type: 'string', default: '1' },
    steps: { type: 'string', default: '6' },
    compare: { type: 'string' },
    keep: { type: 'string' },
  },
});
const root = resolve(import.meta.dirname, '../..');
const outDir = resolve(root, 'node_modules/.cache/jungle-perf');
const [width, height] = values.size.split('x').map(Number);

await build({
  root: resolve(root, 'tests/perf'),
  configFile: false,
  base: './',
  publicDir: false,
  logLevel: 'warn',
  resolve: { tsconfigPaths: true, alias: { '/assets': resolve(root, 'assets') } },
  build: { target: 'es2022', outDir, emptyOutDir: true, chunkSizeWarningLimit: 9000 },
});
if (values.keep) cpSync(outDir, resolve(values.keep), { recursive: true });

const average = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
const percentile = (list, p) => list.toSorted((a, b) => a - b)[Math.floor((list.length - 1) * p)];

const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    // Sem o limite da tela: queremos o tempo do quadro, e não 60 FPS arredondados.
    '--disable-frame-rate-limit',
    '--disable-gpu-vsync',
    // Memória exata, e lida depois da coleta de lixo: sem isto, os números dançam.
    '--enable-precise-memory-info',
    '--js-flags=--expose-gc',
  ],
});
let gpu = '';

async function measure(folder, level) {
  const site = await serve([folder, resolve(root, 'assets')]);
  const page = await browser.newPage({ viewport: { width, height } });
  const problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  let bytes = 0;
  const session = await page.context().newCDPSession(page);
  await session.send('Network.enable');
  session.on('Network.loadingFinished', ({ encodedDataLength }) => (bytes += encodedDataLength));
  try {
    await page.goto(site.url);
    await page.waitForFunction(() => 'runPerf' in window);
    gpu ||= await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'desconhecida';
    });
    if (/swiftshader|llvmpipe|basic render/i.test(gpu)) {
      throw new Error(`Navegador sem placa de vídeo (${gpu}): o resultado não valeria nada.`);
    }
    const request = {
      level,
      quality: values.quality,
      stepsPerFrame: Number(values.steps),
      laps: Number(values.laps),
    };
    const report = await page.evaluate((options) => window.runPerf(options), request);
    if (problems.length > 0) throw new Error(problems.join('\n'));
    return { ...report, megabytes: bytes / 1e6 };
  } finally {
    await page.close();
    await site.close();
  }
}

const describe = (report) => ({
  quadros: report.totalMs.length,
  'média ms': +average(report.totalMs).toFixed(1),
  'p95 ms': +percentile(report.totalMs, 0.95).toFixed(1),
  'pior ms': +Math.max(...report.totalMs).toFixed(0),
  'CPU ms': +average(report.cpuMs).toFixed(1),
  FPS: +(1000 / average(report.totalMs)).toFixed(0),
  'draw calls': Math.round(average(report.drawCalls)),
  'draw calls máx': Math.max(...report.drawCalls),
  'mil triâng.': Math.round(average(report.triangles) / 1000),
  'mil triâng. máx': Math.round(Math.max(...report.triangles) / 1000),
  'heap MB': Math.round(report.memory.at(-1).heapMb ?? 0),
  // Montagens antigas não mediam isto.
  'vídeo MB': Math.round(report.memory.at(-1).videoMb ?? 0),
  texturas: report.memory.at(-1).textures,
  'baixado MB': +report.megabytes.toFixed(1),
  'carga s': +(report.loadMs / 1000).toFixed(1),
  'travada na carga ms': Math.round(report.longestBlockMs),
});

const results = {};
try {
  for (const world of values.worlds.split(',')) {
    const level = world.includes('-') ? world : `${world}-1`;
    if (values.compare) results[`${world} (antes)`] = await measure(resolve(values.compare), level);
    results[world] = await measure(outDir, level);
  }
} finally {
  await browser.close();
}
console.log(`\n${gpu}\n${values.size}, qualidade ${values.quality}`);
console.table(Object.fromEntries(Object.entries(results).map(([k, v]) => [k, describe(v)])));
if (Number(values.laps) > 1) {
  for (const [world, { memory }] of Object.entries(results)) console.log(world, memory);
}
const reports = resolve(root, 'test-results/perf');
mkdirSync(reports, { recursive: true });
const file = resolve(reports, `${values.quality}-${values.size}.json`);
writeFileSync(file, JSON.stringify({ gpu, ...values, date: new Date().toISOString(), results }));
console.log(`Todos os quadros: ${file}`);
