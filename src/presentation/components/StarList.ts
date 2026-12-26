import { type AssetUrl } from '@presentation/AssetUrl';
import { type StarLine } from '@presentation/describe';
import { texts } from '@presentation/i18n/texts';
import { h } from './dom';
import { starIcon } from './Stars';

/** As três estrelas, cada uma com o que a decide. */
export function createStarList(assetUrl: AssetUrl, lines: readonly StarLine[]): HTMLElement {
  return h(
    'ul',
    { class: 'star-list' },
    ...lines.map(({ name, won, text }) =>
      h(
        'li',
        { class: `star-list__item${won ? ' is-won' : ''}` },
        starIcon(assetUrl, won),
        h(
          'p',
          {},
          h(
            'strong',
            {},
            name,
            h(
              'span',
              { class: 'visually-hidden' },
              ` (${won ? texts.stars.won : texts.stars.missed})`,
            ),
          ),
          h('span', {}, text),
        ),
      ),
    ),
  );
}
