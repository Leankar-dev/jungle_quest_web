import { ptBR } from '@presentation/i18n/pt-BR';
import { createErrorScreen } from './createErrorScreen';

/** Um arquivo da cena não veio, mesmo após novas tentativas. */
export function showLoadErrorScreen(root: HTMLElement, onRetry: () => void): void {
  const screen = createErrorScreen(ptBR.loadError, onRetry);
  screen.classList.add('overlay');
  root.replaceChildren(screen);
}
