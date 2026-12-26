import { type MoveCue } from '@application/events/GameEvent';
import { type MotorState } from './PlayerMotor';

/** Menos que isto é um degrau ou a chegada ao renascer, e não um pouso. */
const MIN_AIR_SECONDS = 0.2;

/** Percebe o instante em que o jogador saltou ou pousou. */
export class MoveCues {
  private airSeconds = 0;

  next({ jumped, grounded }: Pick<MotorState, 'jumped' | 'grounded'>, seconds: number) {
    const landed = grounded && this.airSeconds >= MIN_AIR_SECONDS;
    this.airSeconds = grounded ? 0 : this.airSeconds + seconds;
    const cue: MoveCue | null = jumped ? 'jump' : landed ? 'land' : null;
    return cue;
  }
}
