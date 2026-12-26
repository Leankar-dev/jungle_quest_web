const STEP = 0.1;
export const MIN_SCALE = 0.7;
const WINDOW_SECONDS = 1;
/** A meta é 60 quadros por segundo, ou o ritmo do monitor: muitos dizem 60 e entregam 56. */
const FASTEST_GOAL = 1 / 60;
const SLOWEST_GOAL = 1 / 55;
/** Entre os dois limites, nada muda: sem essa folga, a imagem ficaria indo e voltando. */
const TOO_SLOW = 1.05;
const FAST_ENOUGH = 1.02;
const SLOW_WINDOWS_TO_LOWER = 2;
const FAST_WINDOWS_TO_RAISE = 8;
/** Subiu e ficou lento em seguida: aquele tamanho não cabe nesta placa. */
const TRIAL_WINDOWS = 4;
const MAX_FAST_WINDOWS = 256;
/** Se encolher não acelerou nem isto, o limite é outro: bateria, monitor ou processador. */
const USEFUL_GAIN = 0.95;
const REST_WINDOWS = 120;

/**
 * Encolhe a imagem aos poucos até chegar à meta de quadros por segundo, e a devolve quando sobra
 * folga. Só decide: quem muda o tamanho de fato é o ThreeRenderer.
 */
export class AdaptiveResolution {
  private steps = 0;
  private seconds = 0;
  private readonly frames: number[] = [];
  /** Segundos por quadro que esta tela consegue mostrar, pelo melhor que já se viu. */
  private goal = SLOWEST_GOAL;
  private slow = 0;
  private fast = 0;
  private fastNeeded = FAST_WINDOWS_TO_RAISE;
  private sinceRaise = Infinity;
  private rest = 0;
  /** Como estava antes da primeira redução, para saber se ela serviu. */
  private before: { readonly average: number; readonly steps: number } | null = null;

  /** Fração da resolução do nível de qualidade. */
  get scale(): number {
    return 1 - this.steps * STEP;
  }

  /** Volta ao tamanho cheio e esquece o que mediu. */
  reset(): void {
    this.steps = 0;
    this.fastNeeded = FAST_WINDOWS_TO_RAISE;
    this.sinceRaise = Infinity;
    this.rest = 0;
    this.before = null;
    this.startOver();
  }

  /** Descarta a medida em curso: carregar uma fase não diz nada sobre jogar nela. */
  startOver(): void {
    this.seconds = this.slow = this.fast = 0;
    this.frames.length = 0;
  }

  /** Informe o intervalo entre dois quadros. Verdadeiro quando a escala mudou. */
  measure(deltaSeconds: number): boolean {
    this.seconds += deltaSeconds;
    this.frames.push(deltaSeconds);
    if (this.seconds < WINDOW_SECONDS) return false;
    const average = this.seconds / this.frames.length;
    this.learnGoal();
    this.seconds = this.frames.length = 0;
    const steps = this.steps;
    this.judge(average);
    return this.steps !== steps;
  }

  /** O quadro do meio ignora os engasgos: com a placa em dia, ele é o intervalo do monitor. */
  private learnGoal(): void {
    const middle = this.frames.sort((a, b) => a - b)[this.frames.length >> 1] ?? SLOWEST_GOAL;
    this.goal = Math.max(FASTEST_GOAL, Math.min(this.goal, middle));
  }

  private judge(average: number): void {
    this.sinceRaise++;
    if (this.rest > 0) {
      this.rest--;
      return;
    }
    this.slow = average > this.goal * TOO_SLOW ? this.slow + 1 : 0;
    this.fast = average < this.goal * FAST_ENOUGH ? this.fast + 1 : 0;
    if (this.fast > 0) this.before = null;
    if (this.slow >= SLOW_WINDOWS_TO_LOWER) this.lower(average);
    else if (this.fast >= this.fastNeeded && this.steps > 0) this.raise();
  }

  private lower(average: number): void {
    this.slow = 0;
    if (this.sinceRaise <= TRIAL_WINDOWS) {
      // Cada tentativa frustrada espera quatro vezes mais pela próxima.
      this.fastNeeded = Math.min(MAX_FAST_WINDOWS, this.fastNeeded * 4);
    }
    this.sinceRaise = Infinity;
    if (this.scale > MIN_SCALE + STEP / 2) {
      this.before ??= { average, steps: this.steps };
      this.steps++;
      return;
    }
    if (this.before && average > this.before.average * USEFUL_GAIN) {
      this.steps = this.before.steps;
      this.rest = REST_WINDOWS;
    }
    this.before = null;
  }

  private raise(): void {
    this.fast = 0;
    this.sinceRaise = 0;
    this.steps--;
  }
}
