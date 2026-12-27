import { h } from './dom';
import { createIcon, type IconName } from './Icon';

export interface ButtonOptions {
  readonly label: string;
  readonly onClick: () => void;
  readonly icon?: IconName;
  /** `primary` é a ação principal: uma por tela. */
  readonly kind?: 'primary' | 'quiet' | 'danger';
  readonly disabled?: boolean;
  /** Recebe o foco quando a tela abre. */
  readonly autofocus?: boolean;
  /** Só o ícone aparece; o nome vai para o leitor de tela. */
  readonly iconOnly?: boolean;
}

export function createButton(options: ButtonOptions): HTMLButtonElement {
  const { label, onClick, icon, kind = 'quiet', disabled, autofocus, iconOnly } = options;
  const button = h(
    'button',
    {
      type: 'button',
      class: `button button--${kind}${iconOnly ? ' button--icon' : ''}`,
      disabled,
      'data-autofocus': autofocus,
      'aria-label': iconOnly ? label : undefined,
      title: iconOnly ? label : undefined,
    },
    icon ? createIcon(icon) : null,
    iconOnly ? null : label,
  );
  button.addEventListener('click', () => {
    // O Safari não dá foco ao botão clicado. Sem ele, trocar uma tecla não a ouviria, e fechar uma
    // janela não saberia para onde devolver o foco.
    button.focus();
    onClick();
  });
  return button;
}
