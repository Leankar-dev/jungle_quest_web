import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  // Um navegador por vez: todos dividiriam a mesma placa de vídeo e estourariam o tempo.
  workers: 1,
  use: {
    baseURL: 'http://localhost:5173',
    // O Chrome já instalado, com a placa de vídeo real: por software a cena levaria minutos.
    channel: 'chrome',
    // Um botão que não responde falha logo, em vez de gastar o tempo do teste inteiro.
    actionTimeout: 10_000,
    viewport: { width: 1280, height: 720 },
    launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist'] },
  },
  webServer: { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true },
});
