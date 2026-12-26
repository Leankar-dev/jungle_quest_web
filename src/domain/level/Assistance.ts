import { MAX_HEARTS } from '@domain/player/Hearts';
import { type LevelDefinition } from './LevelDefinition';

/** Ajudas que cada pessoa liga se quiser. Estrelas, tempos e conquistas valem igual com elas. */
export interface Assistance {
  readonly extraHearts: boolean;
  readonly noTimeLimit: boolean;
  readonly slowGame: boolean;
}

export const NO_ASSISTANCE: Assistance = {
  extraHearts: false,
  noTimeLimit: false,
  slowGame: false,
};

export const EXTRA_HEARTS = 2;
export const SLOW_SPEED = 0.8;

export const heartsWith = ({ extraHearts }: Assistance): number =>
  MAX_HEARTS + (extraHearts ? EXTRA_HEARTS : 0);

export const speedWith = ({ slowGame }: Assistance): number => (slowGame ? SLOW_SPEED : 1);

/** Resistir por certo tempo não é um limite, e sim o objetivo: esse continua. */
export function definitionWith(
  definition: LevelDefinition,
  { noTimeLimit }: Assistance,
): LevelDefinition {
  if (!noTimeLimit || definition.objective.type !== 'open_chest') return definition;
  return { ...definition, objective: { type: 'open_chest' } };
}
