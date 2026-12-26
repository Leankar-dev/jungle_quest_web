export interface DialogAction {
  readonly label: string;
  readonly onClick: () => void;
}

export interface DialogOptions {
  readonly title: string;
  readonly lines: readonly string[];
  /** A primeira é a principal: vem em destaque e com o foco. */
  readonly actions: readonly DialogAction[];
}

let nextId = 0;

/** O `<dialog>` do navegador já prende o foco e bloqueia o que está atrás. */
export class Dialog {
  private element: HTMLDialogElement | null = null;

  constructor(private readonly root: HTMLElement) {}

  show({ title, lines, actions }: DialogOptions): void {
    this.close();
    const dialog = document.createElement('dialog');
    dialog.className = 'dialog';

    const heading = document.createElement('h2');
    heading.className = 'dialog__title';
    heading.id = `dialog-title-${String(nextId++)}`;
    heading.textContent = title;
    dialog.setAttribute('aria-labelledby', heading.id);

    const paragraphs = lines.map((line) => {
      const paragraph = document.createElement('p');
      paragraph.className = 'dialog__line';
      paragraph.textContent = line;
      return paragraph;
    });

    const buttons = document.createElement('div');
    buttons.className = 'dialog__actions';
    buttons.append(
      ...actions.map(({ label, onClick }, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = i === 0 ? 'button' : 'button button--quiet';
        button.textContent = label;
        button.addEventListener('click', onClick);
        return button;
      }),
    );
    dialog.append(heading, ...paragraphs, buttons);
    // Esc fecharia a janela e deixaria a pessoa sem saída: só os botões fecham.
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
    });
    this.root.append(dialog);
    dialog.showModal();
    this.element = dialog;
  }

  close(): void {
    this.element?.remove();
    this.element = null;
  }
}
