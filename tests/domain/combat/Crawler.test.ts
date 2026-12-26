import { describe, expect, it } from 'vitest';
import { Crawler } from '@domain/combat/Crawler';
import { entityId } from '@domain/shared/ids';

const id = entityId('crawler-1');

describe('Rastejante', () => {
  it('tem 2 de vida', () => {
    expect(Crawler.spawn(id).health.current).toBe(2);
  });

  it.each(['axe', 'stomp'] as const)('um golpe (%s) tira 1 de vida', (source) => {
    const { crawler, events } = Crawler.spawn(id).hit(source);
    expect(crawler.health.current).toBe(1);
    expect(events).toEqual([{ type: 'EnemyHurt', id, source, healthLeft: 1 }]);
  });

  it('machado e pulo se somam: o segundo golpe derrota', () => {
    const { crawler, events } = Crawler.spawn(id).hit('axe').crawler.hit('stomp');
    expect(crawler.isDefeated).toBe(true);
    expect(events.map((event) => event.type)).toEqual(['EnemyHurt', 'EnemyDefeated']);
  });

  it('já derrotado, não é derrotado de novo', () => {
    const defeated = Crawler.spawn(id).hit('axe').crawler.hit('axe').crawler;
    expect(defeated.hit('axe')).toEqual({ crawler: defeated, events: [] });
  });
});
