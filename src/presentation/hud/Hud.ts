import { Hearts } from '@domain/player/Hearts';
import { type AssetUrl } from '@presentation/AssetUrl';
import { h } from '@presentation/components/dom';
import { createIcon } from '@presentation/components/Icon';
import { starIcon } from '@presentation/components/Stars';
import { formatTime } from '@presentation/formatTime';
import { texts } from '@presentation/i18n/texts';
import { type HudGroup, type HudView } from './HudPresenter';

/** O desenho do HUD. Quem decide o que mostrar é o HudPresenter. */
export class Hud implements HudView {
  private readonly hearts: readonly HTMLImageElement[];
  private readonly vitalsText = h('span', { class: 'visually-hidden' });
  private readonly lives = h('span', { 'aria-hidden': 'true' });
  private readonly objective = h('p', { class: 'hud__group hud__objective', role: 'status' });
  private readonly fragments = h('span', { 'aria-hidden': 'true' });
  private readonly fragmentsText = h('span', { class: 'visually-hidden' });
  private readonly time = h('span', { class: 'hud__time' });
  private readonly bossBar = h('meter', { class: 'boss__bar', min: 0 });
  private readonly boss = h(
    'label',
    { class: 'boss', hidden: true },
    texts.hud.bossHealth,
    this.bossBar,
  );
  private readonly announcer = h('p', { class: 'visually-hidden', 'aria-live': 'assertive' });
  private readonly groups: Readonly<Record<HudGroup, HTMLElement>>;
  private readonly element: HTMLElement;

  constructor(
    root: HTMLElement,
    private readonly assetUrl: AssetUrl,
  ) {
    this.hearts = Array.from({ length: Hearts.full().max }, () => h('img', { alt: '' }));
    this.groups = {
      vitals: h('p', { class: 'hud__group' }, ...this.hearts, this.lives, this.vitalsText),
      objective: this.objective,
      progress: h(
        'p',
        { class: 'hud__group' },
        starIcon(assetUrl, true),
        this.fragments,
        this.fragmentsText,
        createIcon('timer'),
        this.time,
      ),
    };
    const { vitals, objective, progress } = this.groups;
    this.element = h(
      'section',
      { class: 'hud', 'aria-label': texts.hud.label, hidden: true },
      vitals,
      h('div', { class: 'hud__center' }, objective, this.boss),
      progress,
      this.announcer,
    );
    root.append(this.element);
  }

  setVisible(visible: boolean): void {
    this.element.hidden = !visible;
  }

  showVitals(hearts: number, lives: number): void {
    this.hearts.forEach((icon, i) => {
      icon.src = this.assetUrl(`ui/icons/heart_${i < hearts ? 'full' : 'empty'}.svg`);
    });
    this.lives.textContent = `×${String(lives)}`;
    this.vitalsText.textContent = `${texts.hud.hearts(hearts)}. ${texts.hud.lives(lives)}`;
  }

  showObjective(text: string): void {
    this.objective.textContent = text;
  }

  showFragments(count: number, total: number): void {
    this.fragments.textContent = `${String(count)}/${String(total)}`;
    this.fragmentsText.textContent = texts.hud.fragments(count, total);
  }

  showTime(seconds: number): void {
    this.time.textContent = formatTime(seconds);
  }

  showBoss(health: { readonly current: number; readonly max: number } | null): void {
    this.boss.hidden = health === null;
    if (!health) return;
    this.bossBar.max = health.max;
    this.bossBar.value = health.current;
  }

  setDiscreet(group: HudGroup, discreet: boolean): void {
    this.groups[group].classList.toggle('is-discreet', discreet);
  }

  announce(text: string): void {
    this.announcer.textContent = text;
  }
}
