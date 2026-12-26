const FOCUSABLE = 'button, a[href], input, summary, [tabindex="0"]';

/** Os controles alcançáveis agora: visíveis e ligados. Do grupo de rádio, só o marcado. */
export function focusableIn(root: ParentNode): readonly HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (element) =>
      !element.matches(':disabled') &&
      element.getClientRects().length > 0 &&
      !(element instanceof HTMLInputElement && element.type === 'radio' && !element.checked),
  );
}

/** Ao abrir uma tela, o foco vai para a ação principal ou, sem ela, para o primeiro controle. */
export function focusFirst(root: ParentNode): void {
  const wanted = root.querySelector<HTMLElement>('[data-autofocus]:not(:disabled)');
  (wanted ?? focusableIn(root)[0])?.focus();
}
