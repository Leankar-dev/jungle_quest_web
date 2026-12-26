import { h, uniqueId } from './dom';

export interface SliderOptions {
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly value: number;
  readonly format: (value: number) => string;
  readonly onChange: (value: number) => void;
}

export function createSlider(options: SliderOptions): HTMLElement {
  const { label, min, max, step, value, format, onChange } = options;
  const id = uniqueId('slider');
  const input = h('input', { type: 'range', id, class: 'slider', min, max, step, value });
  const output = h('output', { class: 'field__value', for: id });
  const show = () => {
    output.textContent = format(input.valueAsNumber);
    input.setAttribute('aria-valuetext', output.textContent);
  };
  show();
  input.addEventListener('input', () => {
    show();
    onChange(input.valueAsNumber);
  });
  return h('div', { class: 'field' }, h('label', { for: id }, label), output, input);
}
