export interface ErrorTexts {
  readonly title: string;
  readonly message: string;
  readonly retry: string;
}

/** Mensagem para quem joga. O detalhe técnico fica no console, a cargo de quem chama. */
export function createErrorScreen(texts: ErrorTexts, onRetry: () => void): HTMLElement {
  const title = document.createElement('h1');
  title.className = 'startup-error__title';
  title.textContent = texts.title;

  const message = document.createElement('p');
  message.textContent = texts.message;

  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'button';
  retry.textContent = texts.retry;
  retry.addEventListener('click', onRetry);

  const screen = document.createElement('main');
  screen.className = 'screen';
  screen.setAttribute('role', 'alert');
  screen.append(title, message, retry);
  return screen;
}
