/**
 * Monta o endereço de um arquivo de assets/. O `base` permite publicar o jogo em uma subpasta
 * sem trocar os caminhos no código.
 */
export function assetUrl(path: string, base: string = import.meta.env.BASE_URL): string {
  return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}
