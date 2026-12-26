import { ptBR } from '@presentation/i18n/pt-BR';

/** Mensagem para quem joga. O detalhe técnico fica no console, a cargo de quem chama. */
export function showStartupErrorScreen(root: HTMLElement, onRetry: () => void): void {
  const title = document.createElement('h1');
  title.className = 'startup-error__title';
  title.textContent = ptBR.startupError.title;

  const message = document.createElement('p');
  message.textContent = ptBR.startupError.message;

  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'button';
  retry.textContent = ptBR.startupError.retry;
  retry.addEventListener('click', onRetry);

  const screen = document.createElement('main');
  screen.className = 'screen';
  screen.setAttribute('role', 'alert');
  screen.append(title, message, retry);
  root.replaceChildren(screen);
}
