import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import packageJson from './package.json' with { type: 'json' };
import { contentSecurityPolicy } from './tools/build/contentSecurityPolicy.ts';

export default defineConfig({
  publicDir: 'assets',
  // Os atalhos @domain/*, @application/* etc. vêm do tsconfig.json: uma lista só para manter.
  resolve: { tsconfigPaths: true },
  // strictPort: se a porta estiver ocupada, avisa em vez de abrir em outra sem você notar.
  server: { port: 5173, strictPort: true },
  // Aparece nos detalhes de um erro: diz em qual versão ele aconteceu.
  define: { 'import.meta.env.VITE_VERSION': JSON.stringify(packageJson.version) },
  build: {
    target: 'es2022',
    // Os avisos de licença das bibliotecas precisam acompanhar o código delas.
    license: { fileName: 'licenses.txt' },
    rolldownOptions: { input: ['index.html', '404.html'] },
  },
  plugins: [
    contentSecurityPolicy(),
    VitePWA({
      // O service worker é nosso (src/main/sw.ts); o plugin só o monta e lista os arquivos.
      strategies: 'injectManifest',
      srcDir: 'src/main',
      filename: 'sw.ts',
      injectRegister: false,
      injectManifest: {
        globPatterns: ['**/*.{html,js,css,svg,png,webp,woff2,glb,hdr,ogg,mp3,txt,md}'],
        maximumFileSizeToCacheInBytes: 20 * 1024 * 1024,
      },
      manifest: {
        name: 'Jungle Quest',
        short_name: 'Jungle Quest',
        description: 'Aventura 3D por quatro mundos, com ou sem internet.',
        lang: 'pt-BR',
        start_url: '.',
        scope: '.',
        display: 'fullscreen',
        background_color: '#0f1f17',
        theme_color: '#0f1f17',
        categories: ['games'],
        icons: [192, 512].map((size) => ({
          src: `ui/icon-${String(size)}.png`,
          sizes: `${String(size)}x${String(size)}`,
          type: 'image/png',
        })),
      },
    }),
  ],
  test: {
    environment: 'node',
    // Os testes de contraste leem as cores do próprio CSS.
    css: true,
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/e2e/**'],
    coverage: {
      include: ['src/domain/**/*.ts', 'src/application/**/*.ts'],
      thresholds: { statements: 95, branches: 95, functions: 95, lines: 95 },
    },
  },
});
