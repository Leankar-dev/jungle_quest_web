import { type LevelRun } from '@domain/level/LevelRun';
import { ptBR } from '@presentation/i18n/pt-BR';

type RunFacts = Pick<LevelRun, 'definition' | 'keys' | 'enemiesDefeated'>;

export function describeObjective({ definition, keys, enemiesDefeated }: RunFacts): string {
  const { objective } = definition;
  switch (objective.type) {
    case 'collect_keys':
      return ptBR.objective.collect_keys(keys, objective.required);
    case 'defeat_enemies':
      return ptBR.objective.defeat_enemies(enemiesDefeated, objective.required);
    case 'reach_portal':
    case 'survive':
    case 'open_chest':
    case 'defeat_boss':
      return ptBR.objective[objective.type];
  }
}
