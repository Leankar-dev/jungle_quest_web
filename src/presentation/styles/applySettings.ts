import { type Settings } from '@application/settings/Settings';

/** Leva as opções visuais ao CSS. As cores e medidas continuam em tokens.css. */
export function applySettings({ textScale }: Settings, reducedMotion: boolean): void {
  const { documentElement: root } = document;
  root.style.setProperty('--text-scale', String(textScale));
  root.dataset.motion = reducedMotion ? 'reduced' : 'full';
}
