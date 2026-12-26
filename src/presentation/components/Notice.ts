import { texts } from '@presentation/i18n/texts';
import { createButton } from './Button';
import { h } from './dom';

/** Aviso no rodapé. Não some sozinho: é sobre perder progresso, então espera ser lido. */
export function showNotice(root: HTMLElement, text: string): void {
  const notice = h('div', { class: 'notice', role: 'status' }, h('p', {}, text));
  notice.append(
    createButton({
      label: texts.notice.close,
      onClick: () => {
        notice.remove();
      },
    }),
  );
  root.append(notice);
}
