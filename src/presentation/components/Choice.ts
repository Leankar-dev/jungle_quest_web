import { h, uniqueId } from './dom';

export interface ChoiceOptions<T extends string | number> {
  readonly label: string;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}

/** Uma opção entre poucas, todas à vista. São botões de rádio com outra roupa. */
export function createChoice<T extends string | number>(options: ChoiceOptions<T>): HTMLElement {
  const name = uniqueId('choice');
  const items = options.options.map(({ value, label }) => {
    const input = h('input', { type: 'radio', name, checked: value === options.value });
    input.addEventListener('change', () => {
      options.onChange(value);
    });
    return h('label', { class: 'choice__item' }, input, h('span', {}, label));
  });
  return h(
    'fieldset',
    { class: 'field choice' },
    h('legend', {}, options.label),
    h('div', { class: 'choice__items' }, ...items),
  );
}
