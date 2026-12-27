import { type Plugin } from 'vite';

/** O que a página pode carregar. Tudo o que não está aqui é proibido. */
const POLICY = {
  'default-src': "'none'",
  // O Rapier é WebAssembly. `wasm-unsafe-eval` libera só isso, e não o eval de texto.
  'script-src': "'self' 'wasm-unsafe-eval'",
  'style-src': "'self'",
  'font-src': "'self'",
  // blob: as texturas dentro dos .glb. data: duas imagens da suavização de bordas (postprocessing).
  'img-src': "'self' blob: data:",
  'connect-src': "'self' blob:",
  'media-src': "'self'",
  'manifest-src': "'self'",
  'worker-src': "'self'",
  'base-uri': "'none'",
  'form-action': "'none'",
};

/**
 * O GitHub Pages não deixa configurar cabeçalhos, então a política vai em uma <meta>. Só no build:
 * o `npm run dev` insere scripts e estilos na página, e seria bloqueado.
 */
export function contentSecurityPolicy(): Plugin {
  const content = Object.entries(POLICY)
    .map(([directive, sources]) => `${directive} ${sources}`)
    .join('; ');
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content },
        // Só vale para o que vem depois dela.
        injectTo: 'head-prepend',
      },
    ],
  };
}
