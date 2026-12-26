import {
  isPlayable,
  type MapLevel,
  type MapWorld,
  STARS_PER_LEVEL,
  suggestLevel,
} from '@application/queries/worldMap';
import { type LevelId, worldOf, type WorldId } from '@domain/shared/ids';
import { type AssetUrl } from '@presentation/AssetUrl';
import { createButton } from '@presentation/components/Button';
import { h } from '@presentation/components/dom';
import { createIcon } from '@presentation/components/Icon';
import { createStarList } from '@presentation/components/StarList';
import { createStars, starIcon } from '@presentation/components/Stars';
import { describeGoal, describeLock, describeStarRules, STAR_KINDS } from '@presentation/describe';
import { formatTime } from '@presentation/formatTime';
import { texts } from '@presentation/i18n/texts';
import { Screen } from './Screen';

export interface MapOptions {
  readonly assetUrl: AssetUrl;
  readonly worlds: readonly MapWorld[];
  /** A fase já escolhida ao abrir; sem ela, a próxima a jogar. */
  readonly selected: LevelId | null;
  readonly onPlay: (id: LevelId) => void;
  readonly onBack: () => void;
  readonly onAchievements: () => void;
  readonly onOptions: () => void;
}

const { map } = texts;

/** Mundos em cima, caminho das fases embaixo e, ao lado, o detalhe da fase escolhida. */
export class MapScreen extends Screen {
  protected readonly element: HTMLElement;
  private readonly path = h('ol', { class: 'path' });
  private readonly detail = h('section', { class: 'panel level-detail', 'aria-live': 'polite' });
  private readonly worldButtons = new Map<WorldId, HTMLButtonElement>();
  private readonly levelButtons = new Map<LevelId, HTMLButtonElement>();

  constructor(private readonly options: MapOptions) {
    super();
    const { assetUrl, worlds, onBack, onAchievements, onOptions } = options;
    const stars = worlds.reduce((total, world) => total + world.stars, 0);
    const maxStars = worlds.reduce((total, world) => total + world.maxStars, 0);

    this.element = h(
      'main',
      { class: 'screen map' },
      h(
        'header',
        { class: 'map__header' },
        createButton({ label: map.back, icon: 'back', iconOnly: true, onClick: onBack }),
        h('h1', { class: 'map__title' }, map.title),
        h(
          'p',
          { class: 'map__stars' },
          starIcon(assetUrl, true),
          h('span', { 'aria-hidden': 'true' }, `${String(stars)}/${String(maxStars)}`),
          h('span', { class: 'visually-hidden' }, map.starCount(stars, maxStars)),
        ),
        createButton({
          label: texts.title.achievements,
          icon: 'achievements',
          iconOnly: true,
          onClick: onAchievements,
        }),
        createButton({
          label: texts.title.options,
          icon: 'settings',
          iconOnly: true,
          onClick: onOptions,
        }),
      ),
      h(
        'nav',
        { class: 'worlds', 'aria-label': map.worlds },
        ...worlds.map((world) => this.createWorldButton(world)),
      ),
      h('div', { class: 'map__body' }, this.path, this.detail),
    );

    const selected = options.selected ?? suggestLevel(worlds);
    this.openWorld(worldOf(selected), selected);
  }

  override back(): void {
    this.options.onBack();
  }

  private createWorldButton(world: MapWorld): HTMLButtonElement {
    const { id, lock, stars, maxStars } = world;
    const button = h(
      'button',
      { type: 'button', class: `world${lock ? ' is-locked' : ''}`, 'data-world': id },
      h('img', { src: this.options.assetUrl(`ui/worlds/${id}.svg`), alt: '' }),
      h('strong', {}, texts.worlds[id]),
      lock
        ? h('span', { class: 'world__status' }, createIcon('lock'), map.worldLocked)
        : h(
            'span',
            { class: 'world__status' },
            starIcon(this.options.assetUrl, stars > 0),
            h('span', { 'aria-hidden': 'true' }, `${String(stars)}/${String(maxStars)}`),
            h('span', { class: 'visually-hidden' }, map.starCount(stars, maxStars)),
          ),
    );
    button.addEventListener('click', () => {
      this.openWorld(id);
    });
    this.worldButtons.set(id, button);
    return button;
  }

  private openWorld(id: WorldId, selected?: LevelId): void {
    const world = this.options.worlds.find((candidate) => candidate.id === id);
    if (!world) return;
    this.element.dataset.world = id;
    for (const [candidate, button] of this.worldButtons) {
      button.setAttribute('aria-pressed', String(candidate === id));
    }
    this.path.setAttribute('aria-label', map.levelsOf(texts.worlds[id]));
    this.levelButtons.clear();
    this.path.replaceChildren(
      ...world.levels.map((level) =>
        h('li', { class: 'path__step' }, this.createLevelButton(level)),
      ),
    );
    const level = world.levels.find((candidate) => candidate.id === selected) ?? world.levels[0];
    if (level) this.select(level);
  }

  private createLevelButton(level: MapLevel): HTMLButtonElement {
    const { id, slot, stars, lock } = level;
    const status = lock ? map.locked : level.definition ? null : map.unavailable;
    const symbol = lock
      ? createIcon('lock')
      : slot === 'boss'
        ? createIcon('boss')
        : slot === 'special'
          ? createIcon('target')
          : slot;
    const button = h(
      'button',
      { type: 'button', class: `level${isPlayable(level) ? '' : ' is-closed'}` },
      h('span', { class: 'level__symbol' }, symbol),
      h(
        'span',
        { class: 'level__text' },
        h('span', { class: 'level__name' }, texts.levels[id]),
        status
          ? h('span', { class: 'level__status' }, status)
          : createStars(
              this.options.assetUrl,
              STAR_KINDS.map((kind) => stars[kind]),
              texts.stars.rating(stars.count, STARS_PER_LEVEL),
            ),
      ),
    );
    // Passar o foco já mostra o detalhe: dá para comparar fases só com as setas.
    button.addEventListener('focus', () => {
      this.select(level);
    });
    button.addEventListener('click', () => {
      this.select(level);
      // No celular, o detalhe pode estar fora da tela.
      this.detail.scrollIntoView({ block: 'nearest' });
      this.detail.querySelector('button')?.focus();
    });
    this.levelButtons.set(id, button);
    return button;
  }

  private select(level: MapLevel): void {
    for (const [id, button] of this.levelButtons) {
      button.setAttribute('aria-pressed', String(id === level.id));
    }
    this.detail.replaceChildren(
      h('p', { class: 'level-detail__slot' }, texts.slots[level.slot]),
      h('h2', { class: 'level-detail__name' }, texts.levels[level.id]),
      ...this.describe(level),
    );
  }

  private describe({ id, lock, definition, stars, bestSeconds }: MapLevel): readonly Node[] {
    const { assetUrl, onPlay } = this.options;
    const rules = definition
      ? [
          h(
            'p',
            { class: 'level-detail__goal' },
            createIcon('target'),
            describeGoal(definition.objective),
          ),
          createStarList(assetUrl, describeStarRules(definition, stars)),
        ]
      : [];
    if (lock) {
      return [
        h(
          'p',
          { class: 'callout' },
          createIcon('lock'),
          h('strong', {}, map.lockedTitle),
          describeLock(lock),
        ),
        ...rules,
      ];
    }
    if (!definition) return [h('p', { class: 'callout' }, createIcon('timer'), map.comingSoon)];
    return [
      ...rules,
      h(
        'p',
        { class: 'level-detail__best' },
        createIcon('timer'),
        bestSeconds === null ? map.noBest : map.best(formatTime(bestSeconds)),
      ),
      createButton({
        label: map.play,
        icon: 'play',
        kind: 'primary',
        autofocus: true,
        onClick: () => {
          onPlay(id);
        },
      }),
    ];
  }
}
