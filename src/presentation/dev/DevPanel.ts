import { ptBR } from '@presentation/i18n/pt-BR';

const FEATURES = ['occlusion', 'fog', 'skyLight'] as const;
const QUALITIES = ['low', 'medium', 'high'] as const;
const STATS = ['fps', 'drawCalls', 'triangles', 'geometries', 'textures', 'programs'] as const;

export type DevFeature = (typeof FEATURES)[number];
export type DevQuality = (typeof QUALITIES)[number];
type Stat = (typeof STATS)[number];

export interface DevPanelOptions {
  readonly quality: DevQuality;
  readonly onQuality: (level: DevQuality) => void;
  readonly onFeature: (feature: DevFeature, enabled: boolean) => void;
  readonly onReload: () => void;
}

const REFRESH_MS = 500;
const texts = ptBR.dev;

/** Ferramenta de desenvolvimento: números do quadro e chaves para ver o que cada efeito faz. */
export class DevPanel {
  private readonly values = new Map<Stat, HTMLElement>();
  private readonly panel = document.createElement('aside');
  private readonly reload = document.createElement('button');
  private frames = 0;
  private since = performance.now();

  constructor(root: HTMLElement, options: DevPanelOptions) {
    this.panel.className = 'dev-panel';
    this.panel.setAttribute('aria-label', texts.title);

    const list = document.createElement('dl');
    for (const stat of STATS) {
      const name = document.createElement('dt');
      name.textContent = texts.stats[stat];
      const value = document.createElement('dd');
      value.dataset.stat = stat;
      value.textContent = '—';
      this.values.set(stat, value);
      list.append(name, value);
    }

    const quality = document.createElement('select');
    for (const level of QUALITIES) {
      quality.add(new Option(texts.qualities[level], level, false, level === options.quality));
    }
    quality.addEventListener('change', () => {
      const level = QUALITIES.find((candidate) => candidate === quality.value);
      if (level) options.onQuality(level);
    });
    const qualityLabel = document.createElement('label');
    qualityLabel.append(texts.quality, quality);

    const toggles = FEATURES.map((feature) => {
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = true;
      input.addEventListener('change', () => {
        options.onFeature(feature, input.checked);
      });
      const label = document.createElement('label');
      label.append(input, texts.features[feature]);
      return label;
    });

    this.reload.type = 'button';
    this.reload.textContent = texts.reload;
    this.reload.addEventListener('click', options.onReload);

    this.panel.append(list, qualityLabel, ...toggles, this.reload);
    root.append(this.panel);
  }

  /** Chame a cada quadro desenhado; os números só mudam na tela duas vezes por segundo. */
  frame(stats: Readonly<Record<Exclude<Stat, 'fps'>, number>>): void {
    this.frames++;
    const now = performance.now();
    const elapsed = now - this.since;
    if (elapsed < REFRESH_MS) return;
    this.show('fps', Math.round((this.frames * 1000) / elapsed));
    for (const stat of STATS) if (stat !== 'fps') this.show(stat, stats[stat]);
    this.frames = 0;
    this.since = now;
  }

  /** Durante o carregamento, os números não valem e recarregar de novo não faz sentido. */
  setBusy(busy: boolean): void {
    this.reload.disabled = busy;
    this.panel.dataset.busy = String(busy);
    if (busy) for (const value of this.values.values()) value.textContent = '—';
    this.frames = 0;
    this.since = performance.now();
  }

  private show(stat: Stat, value: number): void {
    const element = this.values.get(stat);
    if (element) element.textContent = value.toLocaleString('pt-BR');
  }
}
