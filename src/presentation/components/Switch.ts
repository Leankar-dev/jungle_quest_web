import { texts } from '@presentation/i18n/texts';
import { h } from './dom';

/** Interruptor. O estado aparece também em palavras: a cor não é o único sinal. */
export function createSwitch(
  label: string,
  checked: boolean,
  onChange: (checked: boolean) => void,
): HTMLElement {
  const input = h('input', { type: 'checkbox', role: 'switch', class: 'switch__input', checked });
  const state = h('span', { class: 'switch__state', 'aria-hidden': 'true' });
  const showState = () => {
    state.textContent = input.checked ? texts.options.on : texts.options.off;
  };
  showState();
  input.addEventListener('change', () => {
    showState();
    onChange(input.checked);
  });
  return h('label', { class: 'field field--row' }, h('span', {}, label), state, input);
}
