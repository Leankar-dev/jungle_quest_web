export type AnimationState =
  | 'idle'
  | 'idleLook'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'jumpStart'
  | 'airborne'
  | 'land'
  | 'attack'
  | 'hurt'
  | 'dead'
  | 'victory';

/** O número muda a cada entrada no estado: é como a tela percebe dois ataques seguidos. */
export interface AnimationLayer {
  readonly state: AnimationState;
  readonly entry: number;
}

/**
 * Pernas e tronco separados: dá para atacar correndo sem os pés deslizarem.
 * Fora do ataque e do dano, os dois são iguais.
 */
export interface PlayerPose {
  readonly legs: AnimationLayer;
  readonly torso: AnimationLayer;
}

export interface AnimationInput {
  /** Velocidade horizontal, em m/s. */
  readonly speed: number;
  readonly airborne: boolean;
  readonly jumped: boolean;
  readonly attack: boolean;
}

/** Duração das ações que não repetem, em segundos. As dos clipes em docs/02. */
export const ACTION_SECONDS = {
  jumpStart: 0.4,
  land: 0.38,
  attack: 0.6,
  hurt: 0.45,
  idleLook: 4.63,
} as const;
const SECONDS_UNTIL_LOOK = 12;

const MOVING_SPEED = 0.3;
const RUN_SPEED = 2.2;
const SPRINT_SPEED = 5.8;
/** Trocar de estado exige passar um pouco do limite; sem folga, piscaria entre dois. */
const SPEED_SLACK = 0.25;

type Ending = 'dead' | 'victory';
type Action = 'attack' | 'hurt';

/** Decide qual animação tocar. Só observa o movimento; nunca o altera. */
export class PlayerAnimation {
  private legs: AnimationLayer = { state: 'idle', entry: 0 };
  private torso: AnimationLayer = { state: 'idle', entry: 0 };
  private secondsInLegs = 0;
  private action: { readonly name: Action; secondsLeft: number; readonly entry: number } | null =
    null;
  private ending: Ending | null = null;
  private entries = 0;

  get pose(): PlayerPose {
    return { legs: this.legs, torso: this.torso };
  }

  /** O golpe em andamento: qual é e há quantos segundos começou. */
  get attack(): { readonly entry: number; readonly seconds: number } | null {
    if (this.action?.name !== 'attack') return null;
    const { entry, secondsLeft } = this.action;
    return { entry, seconds: ACTION_SECONDS.attack - secondsLeft };
  }

  update(deltaSeconds: number, input: AnimationInput): void {
    this.secondsInLegs += deltaSeconds;
    this.updateAction(deltaSeconds, input.attack);

    const movement = this.ending ?? this.movementState(input);
    // Parado, a ação usa o corpo todo: o golpe ganha o passo à frente do clipe.
    const wholeBody = this.action !== null && isStanding(movement);
    this.enterLegs(wholeBody && this.action ? this.action.name : movement);
    this.enterTorso();
  }

  hurt(): void {
    if (this.ending) return;
    this.action = { name: 'hurt', secondsLeft: ACTION_SECONDS.hurt, entry: ++this.entries };
  }

  die(): void {
    this.end('dead');
  }

  celebrate(): void {
    this.end('victory');
  }

  reset(): void {
    this.ending = null;
    this.action = null;
    this.enterLegs('idle');
    this.enterTorso();
  }

  private end(ending: Ending): void {
    this.ending = ending;
    this.action = null;
  }

  private updateAction(deltaSeconds: number, attack: boolean): void {
    if (this.action) {
      this.action.secondsLeft -= deltaSeconds;
      if (this.action.secondsLeft <= 0) this.action = null;
    }
    if (!attack || this.action || this.ending) return;
    this.action = { name: 'attack', secondsLeft: ACTION_SECONDS.attack, entry: ++this.entries };
  }

  private movementState({ speed, airborne, jumped }: AnimationInput): AnimationState {
    if (jumped) return 'jumpStart';
    const { state } = this.legs;
    if (airborne) {
      const starting = state === 'jumpStart' && this.secondsInLegs < ACTION_SECONDS.jumpStart;
      return starting ? 'jumpStart' : 'airborne';
    }
    const ground = this.groundState(speed);
    if (!isStanding(ground)) return ground;
    // O pouso só toca parado: correndo, ele prenderia os pés enquanto o corpo desliza.
    if (state === 'airborne' || state === 'jumpStart') return 'land';
    if (state === 'land' && this.secondsInLegs < ACTION_SECONDS.land) return 'land';
    return this.idleState();
  }

  private groundState(speed: number): AnimationState {
    const { state } = this.legs;
    const above = (limit: number, active: boolean) =>
      speed > limit + (active ? -SPEED_SLACK : SPEED_SLACK);
    if (above(SPRINT_SPEED, state === 'sprint')) return 'sprint';
    if (above(RUN_SPEED, state === 'run' || state === 'sprint')) return 'run';
    return speed > MOVING_SPEED ? 'walk' : 'idle';
  }

  private idleState(): AnimationState {
    const { state } = this.legs;
    if (state === 'idle' && this.secondsInLegs >= SECONDS_UNTIL_LOOK) return 'idleLook';
    if (state === 'idleLook' && this.secondsInLegs < ACTION_SECONDS.idleLook) return 'idleLook';
    return 'idle';
  }

  private enterLegs(state: AnimationState): void {
    const repeated = this.action?.name === state && this.legs.entry !== this.action.entry;
    if (state === this.legs.state && !repeated) return;
    const entry = this.action?.name === state ? this.action.entry : ++this.entries;
    this.legs = { state, entry };
    this.secondsInLegs = 0;
  }

  private enterTorso(): void {
    this.torso = this.action ? { state: this.action.name, entry: this.action.entry } : this.legs;
  }
}

const isStanding = (state: AnimationState): boolean =>
  state === 'idle' || state === 'idleLook' || state === 'land';
