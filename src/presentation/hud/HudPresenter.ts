import { type GameEvent, type GameEventBus } from '@application/events/GameEvent';
import { type GameSession } from '@application/systems/GameSession';
import { BOSS_HEALTH } from '@domain/combat/Boss';
import { FRAGMENTS_PER_LEVEL } from '@domain/level/LevelDefinition';
import { worldOf } from '@domain/shared/ids';
import { describeObjective } from '@presentation/describe';
import { texts } from '@presentation/i18n/texts';

export const HUD_GROUPS = ['vitals', 'objective', 'progress'] as const;
export type HudGroup = (typeof HUD_GROUPS)[number];

export interface BossStatus {
  readonly name: string;
  readonly current: number;
  readonly max: number;
}

/** O que o presenter pede à tela. Nos testes, um dublê anota os pedidos. */
export interface HudView {
  showVitals(hearts: number, maxHearts: number, lives: number): void;
  showObjective(text: string): void;
  /** Nulo: esta fase não tem fragmentos. */
  showFragments(found: { readonly count: number; readonly total: number } | null): void;
  /** Com limite, `seconds` é o que resta. */
  showTime(seconds: number, isCountdown: boolean): void;
  /** Nulo esconde a barra. */
  showBoss(boss: BossStatus | null): void;
  /** O convite para pular a apresentação do chefe. */
  showSkip(visible: boolean): void;
  setDiscreet(group: HudGroup, discreet: boolean): void;
  /** Só para o leitor de tela. */
  announce(text: string): void;
}

export const SECONDS_UNTIL_DISCREET = 3;
/** Com um só coração, o aviso de perigo não some. */
const DANGER_HEARTS = 1;

/** Depois destes acontecimentos, algum número do HUD pode ter mudado. */
const CHANGES: readonly GameEvent['type'][] = [
  'PlayerHurt',
  'PlayerHealed',
  'LifeLost',
  'LifeGained',
  'PlayerRespawned',
  'FragmentCollected',
  'KeyCollected',
  'EnemyCounted',
  'PortalOpened',
];

/**
 * Decide o que o HUD mostra e quando ele se recolhe. Só trabalha quando algo acontece, e não a
 * cada quadro. O tempo parado também não conta: durante a pausa, o relógio da fase não anda.
 */
export class HudPresenter {
  private readonly shown = new Map<HudGroup, string>();
  private readonly awakeSince = new Map<HudGroup, number>();

  constructor(
    private readonly events: GameEventBus,
    private readonly session: Pick<GameSession, 'attempt'>,
    private readonly view: HudView,
  ) {
    events.on('LevelStarted', () => {
      this.start();
    });
    for (const type of CHANGES) {
      events.on(type, () => {
        this.refresh();
      });
    }
    events.on('ClockTicked', ({ seconds }) => {
      this.showTime(seconds);
      this.retire(seconds);
    });
    this.connectBoss();
    this.connectAnnouncements();
  }

  private start(): void {
    const { attempt } = this.session;
    if (!attempt) return;
    this.shown.clear();
    this.showTime(0);
    // A barra chega com o chefe.
    this.view.showBoss(null);
    this.view.showSkip(false);
    this.refresh();
  }

  private refresh(): void {
    const { attempt } = this.session;
    if (!attempt) return;
    const { run, vitals } = attempt;
    const { current: hearts, max } = vitals.hearts;
    const lives = vitals.lives.count;
    this.show('vitals', `${String(hearts)}|${String(max)}|${String(lives)}`, () => {
      this.view.showVitals(hearts, max, lives);
    });
    const objective = describeObjective(run);
    this.show('objective', objective, () => {
      this.view.showObjective(objective);
    });
    this.show('progress', String(run.fragments), () => {
      this.view.showFragments(
        run.definition.objective.type === 'defeat_boss'
          ? null
          : { count: run.fragments, total: FRAGMENTS_PER_LEVEL },
      );
    });
  }

  private showTime(seconds: number): void {
    const limit = this.timeLimit;
    this.view.showTime(limit === null ? seconds : Math.max(0, limit - seconds), limit !== null);
  }

  /** Segundos para terminar a fase; nulo sem limite. */
  private get timeLimit(): number | null {
    const objective = this.session.attempt?.run.definition.objective;
    return objective?.type === 'open_chest' ? (objective.timeLimitSeconds ?? null) : null;
  }

  /** Só redesenha e acorda o grupo cujo valor mudou de fato. */
  private show(group: HudGroup, value: string, draw: () => void): void {
    if (this.shown.get(group) === value) return;
    this.shown.set(group, value);
    draw();
    this.awakeSince.set(group, this.session.attempt?.run.elapsedSeconds ?? 0);
    this.view.setDiscreet(group, false);
  }

  private retire(seconds: number): void {
    for (const [group, since] of this.awakeSince) {
      if (seconds - since < SECONDS_UNTIL_DISCREET || this.mustStay(group)) continue;
      this.awakeSince.delete(group);
      this.view.setDiscreet(group, true);
    }
  }

  private mustStay(group: HudGroup): boolean {
    const { attempt } = this.session;
    if (!attempt) return false;
    // Na sobrevivência e na corrida, o tempo é o próprio objetivo.
    if (group === 'progress') {
      return attempt.run.definition.objective.type === 'survive' || this.timeLimit !== null;
    }
    return group === 'vitals' && attempt.vitals.hearts.current <= DANGER_HEARTS;
  }

  private connectBoss(): void {
    const { events, view } = this;
    const show = (healthLeft?: number): void => {
      const { attempt } = this.session;
      if (!attempt) return;
      const { id } = attempt.run.definition;
      const max = BOSS_HEALTH[worldOf(id)];
      view.showBoss({ name: texts.levels[id], current: healthLeft ?? max, max });
    };
    events.on('BossArrived', () => {
      show();
      view.showSkip(true);
      const { attempt } = this.session;
      if (attempt)
        view.announce(texts.announce.bossArrived(texts.levels[attempt.run.definition.id]));
    });
    events.on('BossFightStarted', () => {
      view.showSkip(false);
    });
    events.on('BossStunned', () => {
      view.announce(texts.announce.bossStunned);
    });
    events.on('BossHurt', ({ healthLeft }) => {
      show(healthLeft);
    });
    events.on('BossDefeated', () => {
      view.showBoss(null);
    });
  }

  private connectAnnouncements(): void {
    const { announce } = texts;
    this.events.on('CheckpointActivated', () => {
      this.view.announce(announce.checkpoint);
    });
    this.events.on('PlayerHurt', ({ heartsLeft }) => {
      if (heartsLeft > 0) this.view.announce(announce.hurt(heartsLeft));
    });
    this.events.on('LifeLost', ({ livesLeft }) => {
      this.view.announce(announce.lifeLost(livesLeft));
    });
    this.events.on('LifeGained', ({ livesLeft }) => {
      this.view.announce(announce.lifeGained(livesLeft));
    });
  }
}
