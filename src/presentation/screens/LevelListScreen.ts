import { type LevelId } from '@domain/shared/ids';
import { ptBR } from '@presentation/i18n/pt-BR';

export interface LevelCard {
  readonly id: LevelId;
  readonly name: string;
  readonly stars: number;
  readonly unlocked: boolean;
}

/** Provisória: o mapa dos mundos é da fase 08. */
export function showLevelListScreen(
  root: HTMLElement,
  cards: readonly LevelCard[],
  onChoose: (id: LevelId) => void,
): void {
  const title = document.createElement('h1');
  title.className = 'loading__title';
  title.textContent = ptBR.levels.title;

  const list = document.createElement('ul');
  list.className = 'level-list';
  list.append(
    ...cards.map(({ id, name, stars, unlocked }) => {
      const label = document.createElement('strong');
      label.textContent = name;
      const detail = document.createElement('span');
      detail.textContent = unlocked ? ptBR.levels.stars(stars) : ptBR.levels.locked;

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'level-card';
      button.disabled = !unlocked;
      button.append(label, detail);
      button.addEventListener('click', () => {
        onChoose(id);
      });
      const item = document.createElement('li');
      item.append(button);
      return item;
    }),
  );

  const screen = document.createElement('main');
  screen.className = 'screen overlay';
  screen.append(title, list);
  root.replaceChildren(screen);
}
