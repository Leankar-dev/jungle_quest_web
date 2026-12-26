import { type AssetUrl } from '@presentation/AssetUrl';
import { h } from '@presentation/components/dom';
import { createIcon } from '@presentation/components/Icon';
import { starIcon } from '@presentation/components/Stars';
import { formatTime } from '@presentation/formatTime';
import { texts } from '@presentation/i18n/texts';
import { type BossStatus, type HudGroup, type HudView } from './HudPresenter';

/** O desenho do HUD. Quem decide o que mostrar é o HudPresenter. */
export class Hud implements HudView {
  private readonly hearts = h('span', { class: 'hud__hearts', 'aria-hidden': 'true' });
  private readonly vitalsText = h('span', { class: 'visually-hidden' });
  private readonly lives = h('span', { 'aria-hidden': 'true' });
  private readonly objective = h('p', { class: 'hud__group hud__objective', role: 'status' });
  private readonly fragments = h('span', { 'aria-hidden': 'true' });
  private readonly fragmentsText = h('span', { class: 'visually-hidden' });
  private readonly time = h('span', { class: 'hud__time' });
  private readonly bossBar = h('meter', { class: 'boss__bar', min: 0 });
  private readonly bossName = h('strong', { class: 'boss__name', 'aria-hidden': 'true' });
  private readonly skip = h('span', { class: 'boss__skip', hidden: true }, texts.hud.skipIntro);
  private readonly boss = h(
    'div',
    { class: 'boss', hidden: true },
    this.bossName,
    this.bossBar,
    this.skip,
  );
  private readonly fragmentsPart: readonly HTMLElement[];
  private readonly announcer = h('p', { class: 'visually-hidden', 'aria-live': 'assertive' });
  private readonly groups: Readonly<Record<HudGroup, HTMLElement>>;
  private readonly element: HTMLElement;

  constructor(
    root: HTMLElement,
    private readonly assetUrl: AssetUrl,
  ) {
    this.fragmentsPart = [starIcon(assetUrl, true), this.fragments, this.fragmentsText];
    this.groups = {
      vitals: h('p', { class: 'hud__group' }, this.hearts, this.lives, this.vitalsText),
      objective: this.objective,
      progress: h(
        'p',
        { class: 'hud__group' },
        ...this.fragmentsPart,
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

  showVitals(hearts: number, maxHearts: number, lives: number): void {
    this.hearts.replaceChildren(
      ...Array.from({ length: maxHearts }, (_, i) => {
        const src = this.assetUrl(`ui/icons/heart_${i < hearts ? 'full' : 'empty'}.svg`);
        return h('img', { alt: '', src });
      }),
    );
    this.lives.textContent = `×${String(lives)}`;
    this.vitalsText.textContent = `${texts.hud.hearts(hearts)}. ${texts.hud.lives(lives)}`;
  }

  showObjective(text: string): void {
    this.objective.textContent = text;
  }

  showFragments(found: { readonly count: number; readonly total: number } | null): void {
    for (const part of this.fragmentsPart) part.hidden = found === null;
    if (!found) return;
    const { count, total } = found;
    this.fragments.textContent = `${String(count)}/${String(total)}`;
    this.fragmentsText.textContent = texts.hud.fragments(count, total);
  }

  showTime(seconds: number, isCountdown: boolean): void {
    const time = formatTime(seconds);
    this.time.textContent = isCountdown ? texts.hud.timeLeft(time) : time;
  }

  showBoss(boss: BossStatus | null): void {
    this.boss.hidden = boss === null;
    if (!boss) return;
    const { name, current, max } = boss;
    this.bossName.textContent = name;
    this.bossBar.setAttribute('aria-label', texts.hud.bossHealth(name));
    this.bossBar.max = max;
    this.bossBar.value = current;
  }

  showSkip(visible: boolean): void {
    this.skip.hidden = !visible;
  }

  setDiscreet(group: HudGroup, discreet: boolean): void {
    this.groups[group].classList.toggle('is-discreet', discreet);
  }

  announce(text: string): void {
    this.announcer.textContent = text;
  }
}
