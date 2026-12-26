/**
 * Troca um trecho de shader e falha se ele não existir. Uma atualização do Three.js pode mudar
 * esses trechos; sem o erro, o efeito simplesmente sumiria sem ninguém notar.
 */
export function replaceOnce(source: string, search: string, replacement: string): string {
  if (!source.includes(search)) throw new Error(`Trecho de shader não encontrado: ${search}`);
  return source.replace(search, () => replacement);
}
