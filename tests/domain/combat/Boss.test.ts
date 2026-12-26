import { describe, expect, it } from 'vitest';
import { Boss, BOSS_STUN_SECONDS } from '@domain/combat/Boss';

const stunned = (world: Parameters<typeof Boss.spawn>[0] = 'forest') =>
  Boss.spawn(world).stun().boss;

function hitTimes(boss: Boss, times: number) {
  let last = { boss, events: [] as ReturnType<Boss['hit']>['events'] };
  // O núcleo se fecha a cada dois golpes: quem continua batendo precisa atordoar de novo.
  for (let i = 0; i < times; i++) last = last.boss.stun().boss.hit();
  return last;
}

describe('Vida dos chefes', () => {
  it.each([
    ['forest', 6],
    ['desert', 8],
    ['ice', 10],
    ['volcano', 12],
  ] as const)('o chefe de %s tem %i de vida', (world, health) => {
    expect(Boss.spawn(world).health.current).toBe(health);
  });
});

describe('Sequência de golpe do chefe', () => {
  it('avisa, ataca, recupera e volta a andar', () => {
    const states = [Boss.spawn('forest')];
    for (const next of ['warning', 'attacking', 'recovering', 'idle'] as const) {
      const changed = states[states.length - 1]?.moveTo(next);
      if (!changed?.ok) throw new Error(`transição recusada: ${next}`);
      states.push(changed.value);
    }
    expect(states.map((boss) => boss.state)).toEqual([
      'idle',
      'warning',
      'attacking',
      'recovering',
      'idle',
    ]);
  });

  it('nunca ataca sem avisar antes', () => {
    expect(Boss.spawn('forest').moveTo('attacking')).toEqual({
      ok: false,
      error: 'invalid_transition',
    });
  });

  it('atordoado, não pode atacar', () => {
    expect(stunned().moveTo('warning')).toEqual({ ok: false, error: 'invalid_transition' });
  });
});

describe('Vulnerabilidade do chefe', () => {
  it('fora do atordoamento o golpe é recusado', () => {
    const boss = Boss.spawn('forest');
    expect(boss.isVulnerable).toBe(false);
    expect(boss.hit()).toEqual({ boss, events: [{ type: 'BossHitBlocked' }] });
  });

  it('atordoado, leva 1 de dano por golpe', () => {
    const { boss, events } = stunned().hit();
    expect(boss.health.current).toBe(5);
    expect(events).toEqual([{ type: 'BossHurt', healthLeft: 5 }]);
  });

  it('o núcleo se fecha depois de dois golpes, mesmo antes dos 3 s', () => {
    const { boss } = stunned().hit().boss.hit();
    expect(boss).toMatchObject({ state: 'idle', isVulnerable: false });
    expect(boss.hit().events).toEqual([{ type: 'BossHitBlocked' }]);
  });

  it('o atordoamento termina com o tempo e a proteção volta', () => {
    const almost = stunned().tick(BOSS_STUN_SECONDS - 0.1);
    expect(almost.isVulnerable).toBe(true);
    const recovered = almost.tick(0.2);
    expect(recovered).toMatchObject({ state: 'idle', isVulnerable: false });
  });

  it('soltar-se antes da hora fecha a abertura, e só existe para quem está atordoado', () => {
    const free = stunned().breakFree();
    expect(free).toMatchObject({ state: 'idle', isVulnerable: false });
    expect(free.hit().events).toEqual([{ type: 'BossHitBlocked' }]);
    expect(free.breakFree()).toBe(free);
  });

  it('atordoar de novo não prolonga a vulnerabilidade', () => {
    const again = stunned().tick(2).stun();
    expect(again.events).toEqual([]);
    expect(again.boss.tick(1).isVulnerable).toBe(false);
  });

  it('o tempo não muda os outros estados', () => {
    const boss = Boss.spawn('ice');
    expect(boss.tick(60)).toBe(boss);
  });
});

describe('Metade da vida e derrota', () => {
  it('libera o golpe extra na metade da vida, uma única vez', () => {
    expect(hitTimes(stunned(), 2).boss.isEnraged).toBe(false);
    const half = hitTimes(stunned(), 3);
    expect(half.boss.isEnraged).toBe(true);
    expect(half.events).toEqual([{ type: 'BossHurt', healthLeft: 3 }, { type: 'BossEnraged' }]);
    expect(half.boss.hit().events).toEqual([{ type: 'BossHurt', healthLeft: 2 }]);
  });

  it('sem vida, é derrotado e não reage mais', () => {
    const { boss, events } = hitTimes(stunned(), 6);
    expect(boss.state).toBe('defeated');
    expect(events).toEqual([{ type: 'BossHurt', healthLeft: 0 }, { type: 'BossDefeated' }]);
    expect(boss.hit()).toEqual({ boss, events: [] });
    expect(boss.stun()).toEqual({ boss, events: [] });
    expect(boss.moveTo('idle').ok).toBe(false);
  });
});
