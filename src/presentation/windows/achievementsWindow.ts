import { type AchievementStatus } from '@domain/achievements/achievements';
import { type AssetUrl } from '@presentation/AssetUrl';
import { h } from '@presentation/components/dom';
import { createIcon } from '@presentation/components/Icon';
import { type ModalOptions } from '@presentation/components/ModalWindow';
import { texts } from '@presentation/i18n/texts';

export function achievementsWindow(
  assetUrl: AssetUrl,
  statuses: readonly AchievementStatus[],
): ModalOptions {
  const words = texts.achievements;
  const earned = statuses.filter((status) => status.earned).length;
  return {
    title: words.title,
    wide: true,
    content: [
      h('p', { class: 'medals__count' }, words.count(earned, statuses.length)),
      h(
        'ul',
        // Sem botões dentro, a lista precisa do foco para rolar pelo teclado.
        { class: 'medals', tabindex: 0, 'aria-label': words.title },
        ...statuses.map((status) => createMedal(assetUrl, status)),
      ),
    ],
  };
}

function createMedal(assetUrl: AssetUrl, status: AchievementStatus): HTMLElement {
  const { id, earned, current, goal } = status;
  const words = texts.achievements;
  return h(
    'li',
    { class: `medal${earned ? ' is-earned' : ''}` },
    h('img', { src: assetUrl(`ui/achievements/${id}.svg`), alt: '' }),
    h(
      'div',
      {},
      h('strong', {}, words.names[id]),
      h('p', {}, words.rules[id]),
      earned
        ? h('p', { class: 'medal__earned' }, createIcon('check'), words.earned)
        : goal === 1
          ? h('p', { class: 'medal__progress' }, createIcon('lock'), words.locked)
          : h(
              'p',
              { class: 'medal__progress' },
              h('progress', { max: goal, value: current, 'aria-hidden': 'true' }),
              words.progress(current, goal),
            ),
    ),
  );
}
