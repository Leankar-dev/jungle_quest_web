export interface ErrorContext {
  readonly version: string;
  /** O que o navegador diz de si: nome, sistema e versão. */
  readonly browser: string;
  readonly gpu: string | null;
  readonly screen: string;
}

/** Endereços viram caminhos: o que a pessoa tinha aberto depois do `?` não interessa. */
const withoutAddresses = (text: string): string =>
  text.replace(/https?:\/\/[^/\s)]+/g, '').replace(/\?[^\s:)]*/g, '');

function describeCause(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const { name, message, stack = '' } = error;
  const title = `${name}: ${message}`;
  // O Chrome repete o título na pilha; Firefox e Safari, não.
  const trace = stack.startsWith(title) ? stack : `${title}\n${stack}`;
  return error.cause === undefined ? trace : `${trace}\nCausa: ${describeCause(error.cause)}`;
}

/** Tudo o que ajuda a achar o defeito, e nada sobre quem joga. Só sai daqui se a pessoa copiar. */
export function describeError(error: unknown, context: ErrorContext): string {
  return [
    `Jungle Quest ${context.version}`,
    `Navegador: ${context.browser}`,
    `Placa de vídeo: ${context.gpu ?? 'sem WebGL 2'}`,
    `Tela: ${context.screen}`,
    '',
    withoutAddresses(describeCause(error)),
  ].join('\n');
}
