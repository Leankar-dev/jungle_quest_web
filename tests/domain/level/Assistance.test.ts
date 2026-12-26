import { describe, expect, it } from 'vitest';
import { definitionWith, heartsWith, NO_ASSISTANCE, speedWith } from '@domain/level/Assistance';
import { type LevelDefinition } from '@domain/level/LevelDefinition';
import { LevelRun } from '@domain/level/LevelRun';

const race: LevelDefinition = {
  id: 'desert-special',
  objective: { type: 'open_chest', timeLimitSeconds: 75 },
  targetSeconds: 60,
};

describe('Assistência', () => {
  it('desligada, nada muda', () => {
    expect(heartsWith(NO_ASSISTANCE)).toBe(3);
    expect(speedWith(NO_ASSISTANCE)).toBe(1);
    expect(definitionWith(race, NO_ASSISTANCE)).toBe(race);
  });

  it('dá mais corações e deixa o jogo mais lento', () => {
    expect(heartsWith({ ...NO_ASSISTANCE, extraHearts: true })).toBe(5);
    expect(speedWith({ ...NO_ASSISTANCE, slowGame: true })).toBe(0.8);
  });

  it('sem limite, a corrida nunca termina por tempo, e a meta da estrela é a mesma', () => {
    const definition = definitionWith(race, { ...NO_ASSISTANCE, noTimeLimit: true });
    const run = LevelRun.start(definition).tick(1000);
    expect(run.status).toBe('in_progress');
    expect(run.openChest().status).toBe('completed');
    expect(definition.targetSeconds).toBe(60);
  });

  it('resistir por um tempo é o objetivo, e continua igual', () => {
    const survive: LevelDefinition = { ...race, objective: { type: 'survive', seconds: 45 } };
    expect(definitionWith(survive, { ...NO_ASSISTANCE, noTimeLimit: true })).toBe(survive);
  });
});
