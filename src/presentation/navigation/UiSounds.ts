export const CLICK_SOUND = 'ui_click';
export const HOVER_SOUND = 'ui_hover';
export const UI_SOUNDS: readonly string[] = [CLICK_SOUND, HOVER_SOUND];

const CONTROLS = 'button, input, a[href], [role="radio"], [role="switch"]';

/** Escuta a página inteira em um lugar só: botão novo já nasce com som. */
export function connectUiSounds(root: HTMLElement, play: (name: string) => void): void {
  let hovered: Element | null = null;
  const controlAt = ({ target }: Event): Element | null =>
    target instanceof Element ? target.closest(CONTROLS) : null;

  root.addEventListener('click', (event) => {
    if (controlAt(event)) play(CLICK_SOUND);
  });
  root.addEventListener('pointerover', (event) => {
    const control = controlAt(event);
    if (control && control !== hovered) play(HOVER_SOUND);
    hovered = control;
  });
  root.addEventListener('focusin', (event) => {
    // Sem elemento anterior, foi a tela que abriu e focou sozinha: ninguém navegou.
    if (event.relatedTarget !== null && controlAt(event)) play(HOVER_SOUND);
  });
}
