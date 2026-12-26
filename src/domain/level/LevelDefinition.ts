import { type LevelId } from '@domain/shared/ids';
import { type Objective } from './Objective';

export const FRAGMENTS_PER_LEVEL = 20;

/** O que as regras precisam saber de uma fase. Terreno e decoração não interessam aqui. */
export interface LevelDefinition {
  readonly id: LevelId;
  readonly objective: Objective;
  readonly targetSeconds: number;
}
