import { describe, expect, it } from 'vitest';
import { type GameState } from '@application/systems/GameStateMachine';
import { createTestGame } from '../../doubles/createTestGame';

const follow = (path: readonly GameState[]) => {
  const game = createTestGame();
  return { ...game, results: path.map((next) => game.state.moveTo(next).ok) };
};

describe('Estados do jogo', () => {
  it.each<[string, GameState[]]>([
    [
      'vencer e jogar a próxima',
      ['menu', 'map', 'loading', 'playing', 'level_completed', 'loading'],
    ],
    [
      'pausar, voltar e sair',
      ['menu', 'map', 'loading', 'playing', 'paused', 'playing', 'paused', 'map'],
    ],
    [
      'perder e recomeçar',
      ['menu', 'map', 'loading', 'playing', 'game_over', 'loading', 'playing'],
    ],
    ['falha ao carregar volta ao mapa', ['menu', 'map', 'loading', 'map', 'menu']],
  ])('%s', (_name, path) => {
    expect(follow(path).results).not.toContain(false);
  });

  it.each<[GameState[], GameState]>([
    [[], 'playing'],
    [['menu'], 'playing'],
    [['menu', 'map', 'loading'], 'paused'],
    [['menu', 'map', 'loading', 'playing', 'game_over'], 'playing'],
    [['menu'], 'menu'],
  ])('depois de %j, ir para %s é rejeitado e nada muda', (path, forbidden) => {
    const { state, log } = follow(path);
    const before = state.current;
    const eventsBefore = log.length;
    expect(state.moveTo(forbidden)).toEqual({ ok: false, error: 'invalid_transition' });
    expect(state.current).toBe(before);
    expect(log).toHaveLength(eventsBefore);
  });

  it('anuncia cada mudança', () => {
    expect(follow(['menu']).log).toEqual([{ type: 'GameStateChanged', from: 'boot', to: 'menu' }]);
  });
});
