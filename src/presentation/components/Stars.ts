import { type AssetUrl } from '@presentation/AssetUrl';
import { h } from './dom';

export const starIcon = (assetUrl: AssetUrl, won: boolean): HTMLImageElement =>
  h('img', {
    class: 'star',
    src: assetUrl(`ui/icons/star_${won ? 'full' : 'empty'}.svg`),
    alt: '',
  });

/** Fileira de estrelas. `label` diz o mesmo em palavras. */
export function createStars(
  assetUrl: AssetUrl,
  won: readonly boolean[],
  label: string,
): HTMLElement {
  return h(
    'span',
    { class: 'stars', role: 'img', 'aria-label': label },
    ...won.map((isWon) => starIcon(assetUrl, isWon)),
  );
}
