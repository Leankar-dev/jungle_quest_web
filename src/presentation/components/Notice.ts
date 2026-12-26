import { ptBR } from '@presentation/i18n/pt-BR';

/** Aviso discreto no rodapé. Não some sozinho: é sobre perder progresso, então espera ser lido. */
export function showNotice(root: HTMLElement, text: string): void {
  const message = document.createElement('p');
  message.textContent = text;

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'button';
  close.textContent = ptBR.notice.close;

  const notice = document.createElement('div');
  notice.className = 'notice';
  notice.setAttribute('role', 'status');
  notice.append(message, close);
  close.addEventListener('click', () => {
    notice.remove();
  });
  root.append(notice);
}
