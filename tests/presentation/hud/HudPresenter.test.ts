import { describe, expect, it, vi } from 'vitest';
import { entityId, LEVEL_IDS, type LevelId } from '@domain/shared/ids';
import { HudPresenter, type HudView } from '@presentation/hud/HudPresenter';
import { createTestGame } from '../../doubles/createTestGame';
import { progressWith } from '../../doubles/openLevel';

const HALF_SECOND = 0.5;

async function open(id: LevelId) {
  const game = createTestGame(progressWith(LEVEL_IDS));
  const view = {
    showVitals: vi.fn(),
    showObjective: vi.fn(),
    showFragments: vi.fn(),
    showTime: vi.fn(),
    showBoss: vi.fn(),
    showSkip: vi.fn(),
    setDiscreet: vi.fn(),
    announce: vi.fn(),
  } satisfies HudView;
  new HudPresenter(game.events, game.session, view);
  await game.play(id);
  const wait = (seconds: number) => {
    for (let i = 0; i < seconds / HALF_SECOND; i++) game.clock.advance(HALF_SECOND);
  };
  const clear = () => {
    vi.clearAllMocks();
  };
  return { game, view, wait, clear };
}
const fragment = (n: number) => ({ kind: 'fragment', id: entityId(`f${String(n)}`) }) as const;

describe('HUD', () => {
  it('abre com tudo à vista', async () => {
    const { view } = await open('forest-1');
    expect(view.showVitals).toHaveBeenCalledWith(3, 3, 3);
    expect(view.showObjective).toHaveBeenCalledWith('Chegue ao portal');
    expect(view.showFragments).toHaveBeenCalledWith({ count: 0, total: 20 });
    expect(view.showBoss).toHaveBeenLastCalledWith(null);
  });

  it('só trabalha quando algo acontece: o relógio, uma vez por segundo', async () => {
    const { game, view, clear } = await open('forest-1');
    clear();
    for (let i = 0; i < 119; i++) game.clock.advance(1 / 60);
    expect(view.showTime.mock.calls).toEqual([[1, false]]);
    expect(view.showVitals).not.toHaveBeenCalled();
    expect(view.showFragments).not.toHaveBeenCalled();
  });

  it('recolhe após 3 s, e só o grupo que mudou volta', async () => {
    const { game, view, wait, clear } = await open('forest-1');
    wait(2);
    expect(view.setDiscreet).not.toHaveBeenCalledWith('vitals', true);
    wait(1);
    expect(view.setDiscreet.mock.calls.slice(-3)).toEqual([
      ['vitals', true],
      ['objective', true],
      ['progress', true],
    ]);
    clear();
    game.collectItem.execute(fragment(1));
    expect(view.showFragments.mock.calls).toEqual([[{ count: 1, total: 20 }]]);
    expect(view.setDiscreet.mock.calls).toEqual([['progress', false]]);
    clear();
    wait(4);
    expect(view.setDiscreet.mock.calls).toEqual([['progress', true]]);
  });

  it('com um só coração, o perigo continua à vista', async () => {
    const { game, view, wait, clear } = await open('forest-1');
    game.damagePlayer.execute({ source: 'hit' });
    expect(view.showVitals).toHaveBeenLastCalledWith(2, 3, 3);
    wait(2);
    game.damagePlayer.execute({ source: 'hit' });
    expect(view.announce).toHaveBeenLastCalledWith('Você se feriu. Corações: 1.');
    clear();
    wait(5);
    expect(view.setDiscreet).not.toHaveBeenCalledWith('vitals', true);
  });

  it('a barra chega com o chefe, e não antes', async () => {
    const { game, view } = await open('forest-boss');
    expect(view.showBoss).toHaveBeenLastCalledWith(null);
    expect(view.showFragments).toHaveBeenLastCalledWith(null);
    game.events.publish({ type: 'BossArrived' });
    const name = 'Guardião Musgoso';
    expect(view.showBoss).toHaveBeenLastCalledWith({ name, current: 6, max: 6 });
    expect(view.showSkip).toHaveBeenLastCalledWith(true);
    game.events.publish({ type: 'BossFightStarted' });
    expect(view.showSkip).toHaveBeenLastCalledWith(false);
    game.events.publish({ type: 'BossStunned' });
    expect(view.announce).toHaveBeenLastCalledWith('O núcleo está exposto. Ataque!');
    game.events.publish({ type: 'BossHurt', healthLeft: 4 });
    expect(view.showBoss).toHaveBeenLastCalledWith({ name, current: 4, max: 6 });
    game.events.publish({ type: 'BossDefeated' });
    expect(view.showBoss).toHaveBeenLastCalledWith(null);
  });

  it('com limite de tempo, conta para trás e não se recolhe', async () => {
    const { view, wait, clear } = await open('forest-special');
    clear();
    wait(5);
    expect(view.showTime).toHaveBeenLastCalledWith(70, true);
    expect(view.setDiscreet).not.toHaveBeenCalledWith('progress', true);
    expect(view.setDiscreet).toHaveBeenCalledWith('objective', true);
  });
});
