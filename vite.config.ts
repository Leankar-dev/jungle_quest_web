import { defineConfig } from 'vitest/config';

export default defineConfig({
  publicDir: 'assets',
  // Os atalhos @domain/*, @application/* etc. vêm do tsconfig.json: uma lista só para manter.
  resolve: { tsconfigPaths: true },
  // strictPort: se a porta estiver ocupada, avisa em vez de abrir em outra sem você notar.
  server: { port: 5173, strictPort: true },
  build: { target: 'es2022' },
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
