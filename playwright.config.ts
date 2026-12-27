import { defineConfig } from '@playwright/test';

// Só o que este arquivo usa do Node, para não instalar os tipos dele inteiros.
declare const process: { readonly env: Readonly<Record<string, string | undefined>> };
const isCi = process.env.CI !== undefined;

/** Medem memória de vídeo, som e toque pelas ferramentas do Chrome: não existem nos outros dois. */
const CHROME_ONLY = /(audio|bosses|scene-memory|touch|worlds)\.spec\.ts/;

/** As imagens guardadas são as do contêiner dos testes; em outro sistema, as letras mudam. */
const CONTAINER_ONLY = isCi ? [] : [/screens\.spec\.ts/];
const ignored = [CHROME_ONLY, ...CONTAINER_ONLY];

const chrome = isCi
  ? {
      browserName: 'chromium' as const,
      // Os servidores do GitHub não têm placa de vídeo: o Mesa, do Linux, desenha pelo processador.
      launchOptions: { args: ['--use-angle=gl', '--ignore-gpu-blocklist'] },
    }
  : {
      // O Chrome já instalado, com a placa de vídeo real.
      channel: 'chrome',
      launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist'] },
    };

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: isCi ? 180_000 : 90_000,
  expect: { timeout: isCi ? 20_000 : 5_000 },
  // Um navegador por vez: todos dividiriam a mesma placa de vídeo e estourariam o tempo.
  workers: 1,
  forbidOnly: isCi,
  reporter: isCi ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    // Um botão que não responde falha logo, em vez de gastar o tempo do teste inteiro.
    actionTimeout: isCi ? 30_000 : 10_000,
    viewport: { width: 1280, height: 720 },
    // Sem placa de vídeo, um quarto dos pixels: a tela tem o mesmo tamanho, só que menos nítida.
    deviceScaleFactor: isCi ? 0.5 : 1,
    // Pelo mesmo motivo: com "menos movimento", a floresta atrás do menu é uma imagem parada.
    contextOptions: isCi ? { reducedMotion: 'reduce' } : {},
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: chrome, testIgnore: ignored },
    { name: 'chromium-only', use: chrome, testMatch: CHROME_ONLY },
    { name: 'firefox', use: { browserName: 'firefox' }, testIgnore: ignored },
    { name: 'webkit', use: { browserName: 'webkit' }, testIgnore: ignored },
  ],
  webServer: { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: !isCi },
});
