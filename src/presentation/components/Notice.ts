import { texts } from '@presentation/i18n/texts';
import { createButton } from './Button';
import { h } from './dom';

export interface NoticeAction {
  readonly label: string;
  readonly onClick: () => void;
}

/** Aviso no rodapé. Não some sozinho: espera ser lido. Devolve a função que o fecha. */
export function showNotice(root: HTMLElement, text: string, action?: NoticeAction): () => void {
  const notice = h('div', { class: 'notice', role: 'status' }, h('p', {}, text));
  const close = () => {
    notice.remove();
  };
  if (action) notice.append(createButton({ ...action, kind: 'primary' }));
  notice.append(
    createButton({ label: action ? texts.notice.later : texts.notice.close, onClick: close }),
  );
  root.append(notice);
  return close;
}
