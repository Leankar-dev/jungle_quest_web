import { assertCount } from '@domain/shared/assert';

export type Objective =
  | { readonly type: 'reach_portal' }
  | { readonly type: 'collect_keys'; readonly required: number }
  | { readonly type: 'defeat_enemies'; readonly required: number }
  | { readonly type: 'survive'; readonly seconds: number }
  | { readonly type: 'open_chest'; readonly timeLimitSeconds?: number }
  | { readonly type: 'defeat_boss' };

/** O que já aconteceu na fase e interessa a algum objetivo. */
export interface ObjectiveFacts {
  readonly elapsedSeconds: number;
  readonly keys: number;
  readonly enemiesDefeated: number;
  readonly portalReached: boolean;
  readonly chestOpened: boolean;
  readonly bossDefeated: boolean;
}

export function assertObjective(objective: Objective): void {
  if (objective.type === 'collect_keys' || objective.type === 'defeat_enemies') {
    assertCount(objective.required, 'Quantidade do objetivo', 1);
  }
  const seconds =
    objective.type === 'survive'
      ? objective.seconds
      : objective.type === 'open_chest'
        ? objective.timeLimitSeconds
        : undefined;
  if (seconds !== undefined && !(Number.isFinite(seconds) && seconds > 0)) {
    throw new RangeError(`A duração do objetivo precisa ser maior que zero: ${String(seconds)}`);
  }
}

/** Só as fases de portal e de chaves terminam em um portal. */
export function isPortalOpen(objective: Objective, facts: ObjectiveFacts): boolean {
  if (objective.type === 'collect_keys') return facts.keys >= objective.required;
  return objective.type === 'reach_portal';
}

// Sem `default` de propósito: um tipo novo de objetivo esquecido aqui não compila.
export function isObjectiveMet(objective: Objective, facts: ObjectiveFacts): boolean {
  switch (objective.type) {
    case 'reach_portal':
    case 'collect_keys':
      return facts.portalReached;
    case 'defeat_enemies':
      return facts.enemiesDefeated >= objective.required;
    case 'survive':
      return facts.elapsedSeconds >= objective.seconds;
    case 'open_chest':
      return facts.chestOpened;
    case 'defeat_boss':
      return facts.bossDefeated;
  }
}

export function isTimeUp(objective: Objective, facts: ObjectiveFacts): boolean {
  return (
    objective.type === 'open_chest' &&
    objective.timeLimitSeconds !== undefined &&
    facts.elapsedSeconds >= objective.timeLimitSeconds
  );
}
