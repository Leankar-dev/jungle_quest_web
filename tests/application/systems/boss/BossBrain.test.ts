import { describe, expect, it } from 'vitest';
import { BossBrain, type BossPhase } from '@application/systems/boss/BossBrain';
import { type AttackKind, BOSS, BOSSES } from '@application/systems/boss/bossConfig';
import { SeededRandom } from '@infrastructure/system/SeededRandom';

const STEP = 1 / 60;

function create(world: keyof typeof BOSSES = 'forest', seed = 1) {
  return new BossBrain(BOSSES[world], new SeededRandom(seed));
}

/** Avança até a fase pedida e devolve quanto levou. */
function until(brain: BossBrain, phase: BossPhase, distance: number | null = 5): number {
  let seconds = 0;
  while (brain.phase !== phase) {
    brain.update(STEP, distance);
    seconds += STEP;
    if (seconds > 30) throw new Error(`nunca chegou a ${phase}; está em ${brain.phase}`);
  }
  return seconds;
}

describe('Máquina de estados dos chefes', () => {
  it('se apresenta em até 4 s e só então anda', () => {
    const brain = create();
    expect(brain.phase).toBe('arriving');
    expect(until(brain, 'walking')).toBeLessThanOrEqual(4);
  });

  it('a apresentação pode ser pulada, mas não no primeiro instante', () => {
    const brain = create();
    expect(brain.skipArrival()).toBe(false);
    for (let i = 0; i < 30; i++) brain.update(STEP, 5);
    expect(brain.skipArrival()).toBe(true);
    brain.update(STEP, 5);
    expect(brain.phase).toBe('walking');
  });

  it('avisa, ataca, recupera e volta a andar, no tempo dos clipes', () => {
    const brain = create();
    until(brain, 'warning');
    const warned = until(brain, 'attacking');
    expect(warned).toBeCloseTo(brain.attack === 'slam' ? 1.15 : 1, 1);
    until(brain, 'recovering');
    until(brain, 'walking');
  });

  it('sem jogador para atacar, espera', () => {
    const brain = create();
    until(brain, 'walking');
    for (let i = 0; i < 600; i++) brain.update(STEP, null);
    expect(brain.phase).toBe('walking');
  });

  it('a investida só termina quando a luta avisa', () => {
    const brain = create('desert');
    until(brain, 'walking');
    until(brain, 'attacking', 12);
    for (let i = 0; i < 5 && brain.attack !== 'charge'; i++) {
      until(brain, 'walking', 12);
      until(brain, 'attacking', 12);
    }
    expect(brain.attack).toBe('charge');
    for (let i = 0; i < 120; i++) brain.update(STEP, 12);
    expect(brain.phase).toBe('attacking');
    brain.endAttack();
    expect(brain.phase).toBe('recovering');
  });
});

describe('Escolha do golpe', () => {
  function attacks(world: keyof typeof BOSSES, distance: number, count: number): AttackKind[] {
    const brain = create(world, 7);
    return Array.from({ length: count }, () => {
      until(brain, 'warning', distance);
      const { attack } = brain;
      until(brain, 'attacking', distance);
      brain.endAttack();
      until(brain, 'walking', distance);
      return attack ?? 'slam';
    });
  }

  it.each(['forest', 'desert', 'ice', 'volcano'] as const)(
    '%s nunca repete o mesmo golpe mais de duas vezes',
    (world) => {
      for (const distance of [1, 5, 15]) {
        const list = attacks(world, distance, 200);
        const triples = list.filter((kind, i) => kind === list[i + 1] && kind === list[i + 2]);
        expect(triples).toEqual([]);
      }
    },
  );

  it('a distância muda a escolha', () => {
    const share = (distance: number): number =>
      attacks('forest', distance, 200).filter((kind) => kind === 'slam').length / 200;
    // De longe, a pancada só aparece para não repetir o arremesso.
    expect(share(2)).toBeGreaterThan(0.6);
    expect(share(12)).toBeLessThan(0.4);
  });
});

describe('Atordoado e na metade da vida', () => {
  const strike = (brain: BossBrain, times: number) =>
    Array.from({ length: times }, () => {
      brain.stun();
      return brain.hit();
    }).flat();

  it('atordoar interrompe qualquer golpe e acaba em 3 s', () => {
    const brain = create();
    until(brain, 'warning');
    expect(brain.stun()).toEqual([{ type: 'BossStunned' }]);
    expect(brain.phase).toBe('stunned');
    expect(until(brain, 'walking')).toBeCloseTo(3, 1);
  });

  it('durante a apresentação, nada o atordoa', () => {
    expect(create().stun()).toEqual([]);
  });

  it('ruge uma única vez, quando se levanta', () => {
    const brain = create();
    until(brain, 'walking');
    const events = strike(brain, 3);
    expect(events.filter(({ type }) => type === 'BossEnraged')).toHaveLength(1);
    expect(until(brain, 'enraging')).toBeLessThan(3.1);
    expect(until(brain, 'walking')).toBeCloseTo(BOSS.roarSeconds, 1);

    expect(strike(brain, 1).map(({ type }) => type)).toEqual(['BossHurt']);
    const phases = new Set<BossPhase>();
    for (let i = 0; i < 1200; i++) phases.add(brain.update(STEP, 5) ?? 'walking');
    expect(phases).not.toContain('enraging');
  });

  it('na segunda metade, descansa menos entre os golpes', () => {
    const calm = create();
    until(calm, 'walking');
    const before = until(calm, 'warning');
    strike(calm, 3);
    until(calm, 'enraging');
    until(calm, 'walking');
    expect(until(calm, 'warning')).toBeLessThan(before * 0.75);
  });

  it('derrotado, não faz mais nada', () => {
    const brain = create();
    until(brain, 'walking');
    strike(brain, 6);
    expect(brain.phase).toBe('defeated');
    for (let i = 0; i < 600; i++) expect(brain.update(STEP, 3)).toBeNull();
    expect(brain.stun()).toEqual([]);
  });
});
