export interface TuningNumber {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly onChange: (value: number) => void;
}

export interface TuningToggle {
  readonly label: string;
  readonly value: boolean;
  readonly onChange: (value: boolean) => void;
}

export interface TuningPanelOptions {
  readonly title: string;
  readonly resetLabel: string;
  readonly numbers: readonly TuningNumber[];
  readonly toggles: readonly TuningToggle[];
  readonly actions: readonly { readonly label: string; readonly onClick: () => void }[];
}

/** Controles para mudar números do jogo enquanto se joga. Ferramenta de desenvolvimento. */
export function createTuningPanel(options: TuningPanelOptions): HTMLElement {
  const resets: (() => void)[] = [];
  const panel = document.createElement('details');
  panel.className = 'dev-panel dev-panel--tuning';
  const title = document.createElement('summary');
  title.textContent = options.title;
  panel.append(title);

  for (const { label, value, min, max, step, onChange } of options.numbers) {
    const input = document.createElement('input');
    Object.assign(input, { type: 'range', min, max, step });
    const output = document.createElement('output');
    const show = () => {
      output.textContent = input.valueAsNumber.toLocaleString('pt-BR');
    };
    const apply = (next: number) => {
      input.valueAsNumber = next;
      show();
      onChange(next);
    };
    input.valueAsNumber = value;
    show();
    input.addEventListener('input', () => {
      apply(input.valueAsNumber);
    });
    resets.push(() => {
      apply(value);
    });
    const row = document.createElement('label');
    row.className = 'dev-panel__slider';
    // O controle antes do número: o rótulo pertence ao primeiro campo que encontra.
    row.append(label, input, output);
    panel.append(row);
  }

  for (const { label, value, onChange } of options.toggles) {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = value;
    input.addEventListener('change', () => {
      onChange(input.checked);
    });
    resets.push(() => {
      input.checked = value;
      onChange(value);
    });
    const row = document.createElement('label');
    row.append(input, label);
    panel.append(row);
  }

  const buttons = document.createElement('div');
  buttons.className = 'dev-panel__actions';
  const reset = {
    label: options.resetLabel,
    onClick: () => {
      for (const undo of resets) undo();
    },
  };
  for (const { label, onClick } of [...options.actions, reset]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', onClick);
    buttons.append(button);
  }
  panel.append(buttons);
  return panel;
}
