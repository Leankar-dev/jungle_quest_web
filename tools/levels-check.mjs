// Confere todas as fases: formato, regras de sentido e alcance dos pulos. Uso: npm run levels:check
// O Vite traduz o TypeScript e resolve os atalhos (@domain/...), então não há dependência nova.
import { readdir, readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { createServer } from 'vite';

const DATA = 'src/infrastructure/levels/data';
const vite = await createServer({
  appType: 'custom',
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
});

let failures = 0;
try {
  const { parseLevel } = await vite.ssrLoadModule('/src/infrastructure/levels/parseLevel.ts');
  const { checkReachability } = await vite.ssrLoadModule('/src/application/levels/reachability.ts');

  for (const file of (await readdir(DATA)).filter((name) => name.endsWith('.json')).sort()) {
    const { issues, summary } = check(await readFile(join(DATA, file), 'utf8'), basename(file, '.json'));
    console.log(`${issues.length === 0 ? '✓' : '✗'} ${file}  ${summary}`);
    for (const { path, message } of issues) console.log(`    ${path}: ${message}`);
    failures += issues.length;
  }

  function check(text, expectedId) {
    let data;
    try {
      data = JSON.parse(text);
    } catch (error) {
      return { summary: '', issues: [{ path: '(arquivo)', message: error.message }] };
    }
    const level = parseLevel(data);
    if (!level.ok) return { summary: '', issues: level.error };
    const { jumps, issues } = checkReachability(level.value);
    if (level.value.id !== expectedId) {
      issues.push({ path: 'id', message: `o arquivo se chama ${expectedId}.json` });
    }
    const leaps = jumps.filter(({ style }) => style !== 'walk');
    const most = (key) => Math.max(0, ...leaps.map((jump) => jump[key])).toFixed(1);
    const sprints = leaps.filter(({ style }) => style === 'sprint').length;
    return {
      issues,
      summary: `${leaps.length} pulos · maior vão ${most('gap')} m · maior subida ${most('rise')} m · ${sprints} só disparando`,
    };
  }
} finally {
  await vite.close();
}

if (failures > 0) {
  console.error(`\n${failures} problema(s) nas fases.`);
  process.exitCode = 1;
}
