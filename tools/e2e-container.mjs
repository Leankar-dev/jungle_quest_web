/**
 * Roda os testes de navegador no mesmo contêiner do GitHub Actions, com 4 processadores e sem placa
 * de vídeo. Precisa do Docker aberto. Os argumentos vão para o Playwright:
 *
 *   npm run test:e2e:ci -- screens --update-snapshots
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const { devDependencies } = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const image = `mcr.microsoft.com/playwright:v${devDependencies['@playwright/test']}-noble`;

// O código é copiado: o node_modules do Windows não serve no Linux, e o do Linux fica em um volume.
const script = `
set -e
cd /work
tar -C /project --exclude=./node_modules --exclude=./dist --exclude=./docs --exclude=./.git \\
  --exclude=./test-results --exclude=./playwright-report --exclude=./coverage -cf - . | tar xf -
if ! cmp -s package-lock.json node_modules/.installed; then
  npm ci --no-audit --no-fund
  cp package-lock.json node_modules/.installed
fi
status=0
# xvfb: sem uma tela, mesmo de mentira, o Firefox do contêiner não tem WebGL.
xvfb-run -a npx playwright test "$@" || status=$?
rm -rf /project/test-results/container && mkdir -p /project/test-results/container
cp -r test-results/. /project/test-results/container/ 2>/dev/null || true
case " $* " in *" --update-snapshots"*) cp -r tests/e2e/*-snapshots /project/tests/e2e/ ;; esac
exit $status
`;

const { status } = spawnSync(
  'docker',
  [
    ...['run', '--rm', '--init', '--cpus=4', '-e', 'CI=1', '-e', 'HOME=/root'],
    ...['-v', `${root}:/project`, '-v', 'jungle-quest-e2e-modules:/work/node_modules', '-w', '/work'],
    ...[image, 'bash', '-c', script, 'e2e', ...process.argv.slice(2)],
  ],
  { stdio: 'inherit' },
);
process.exit(status ?? 1);
