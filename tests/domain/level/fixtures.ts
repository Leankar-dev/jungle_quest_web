import { type LevelDefinition } from '@domain/level/LevelDefinition';
import { LevelRun } from '@domain/level/LevelRun';
import { entityId } from '@domain/shared/ids';

export const portalLevel: LevelDefinition = {
  id: 'forest-1',
  objective: { type: 'reach_portal' },
  targetSeconds: 90,
};
export const bossLevel: LevelDefinition = {
  id: 'forest-boss',
  objective: { type: 'defeat_boss' },
  targetSeconds: 150,
};
export const survivalLevel: LevelDefinition = {
  id: 'desert-3',
  objective: { type: 'survive', seconds: 90 },
  targetSeconds: 90,
};

export const startWith = (objective: LevelDefinition['objective']) =>
  LevelRun.start({ ...portalLevel, objective });

export function collectFragments(run: LevelRun, count: number): LevelRun {
  let next = run;
  for (let i = 0; i < count; i++) next = next.collectFragment(entityId(`fragment-${String(i)}`));
  return next;
}
