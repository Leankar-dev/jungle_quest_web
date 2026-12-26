import { describe, expect, it } from 'vitest';
import { type Objective } from '@domain/level/Objective';
import { formatTime } from '@presentation/formatTime';
import { describeObjective } from '@presentation/hud/describeObjective';

const describeWith = (objective: Objective, done = 0) =>
  describeObjective({
    definition: { id: 'forest-1', objective, targetSeconds: 60 },
    keys: done,
    enemiesDefeated: done,
  });

describe('Textos do HUD', () => {
  it('o objetivo acompanha o progresso', () => {
    expect(describeWith({ type: 'collect_keys', required: 3 }, 2)).toBe(
      'Encontre as chaves: 2 de 3',
    );
    expect(describeWith({ type: 'collect_keys', required: 3 }, 3)).toContain('O portal abriu');
    expect(describeWith({ type: 'defeat_enemies', required: 8 }, 5)).toBe(
      'Derrote os rastejantes: 5 de 8',
    );
    expect(describeWith({ type: 'reach_portal' })).toBe('Chegue ao portal');
  });

  it.each([
    [0, '0:00'],
    [59.9, '0:59'],
    [75, '1:15'],
  ])('%f s aparece como %s', (seconds, text) => {
    expect(formatTime(seconds)).toBe(text);
  });
});
