import { type Attempt } from '@application/systems/GameSession';
import { FRAGMENTS_PER_LEVEL } from '@domain/level/LevelDefinition';
import { Hearts } from '@domain/player/Hearts';
import { formatTime } from '@presentation/formatTime';
import { ptBR } from '@presentation/i18n/pt-BR';
import { describeObjective } from './describeObjective';

/** Provisório: a fase 08 redesenha. */
export class Hud {
  private readonly element = document.createElement('section');
  private readonly hearts: readonly HTMLImageElement[];
  private readonly vitals = document.createElement('span');
  private readonly lives = document.createElement('span');
  private readonly objective = document.createElement('span');
  private readonly fragments = document.createElement('span');
  private readonly time = document.createElement('span');

  constructor(
    root: HTMLElement,
    private readonly iconUrl: (name: string) => string,
  ) {
    this.element.className = 'hud';
    this.element.setAttribute('aria-label', ptBR.hud.label);
    this.hearts = Array.from({ length: Hearts.full().max }, () => this.createIcon('heart_full'));

    // Os desenhos são para quem vê; a frase (aria-label), para o leitor de tela.
    this.vitals.setAttribute('role', 'img');
    this.vitals.append(...this.hearts, this.lives);
    this.objective.setAttribute('role', 'status');
    const progress = document.createElement('span');
    progress.append(
      this.createIcon('star_full'),
      this.fragments,
      this.createIcon('timer'),
      this.time,
    );
    for (const group of [this.vitals, this.objective, progress]) {
      group.className = 'hud__group';
      this.element.append(group);
    }
    root.append(this.element);
    this.setVisible(false);
  }

  setVisible(visible: boolean): void {
    this.element.hidden = !visible;
  }

  show({ run, vitals }: Attempt): void {
    const hearts = vitals.hearts.current;
    const lives = vitals.lives.count;
    this.hearts.forEach((icon, i) => {
      const url = this.iconUrl(i < hearts ? 'heart_full' : 'heart_empty');
      if (icon.getAttribute('src') !== url) icon.src = url;
    });
    const label = `${ptBR.hud.hearts(hearts)}. ${ptBR.hud.lives(lives)}`;
    if (this.vitals.ariaLabel !== label) this.vitals.ariaLabel = label;
    write(this.lives, `×${String(lives)}`);
    write(this.objective, describeObjective(run));
    write(this.fragments, `${String(run.fragments)}/${String(FRAGMENTS_PER_LEVEL)}`);
    write(this.time, formatTime(run.elapsedSeconds));
  }

  dispose(): void {
    this.element.remove();
  }

  private createIcon(name: string): HTMLImageElement {
    const icon = document.createElement('img');
    icon.src = this.iconUrl(name);
    icon.alt = '';
    return icon;
  }
}

/** Chamado a cada quadro: só toca na página quando o texto muda. */
function write(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}
