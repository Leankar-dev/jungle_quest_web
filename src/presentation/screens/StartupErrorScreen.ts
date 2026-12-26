import { ptBR } from '@presentation/i18n/pt-BR';
import { createErrorScreen } from './createErrorScreen';

export function showStartupErrorScreen(root: HTMLElement, onRetry: () => void): void {
  root.replaceChildren(createErrorScreen(ptBR.startupError, onRetry));
}
