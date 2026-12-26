import { describe, expect, it } from 'vitest';
import { PlayerProgress } from '@domain/progress/PlayerProgress';
import { createTestGame } from '../../doubles/createTestGame';
import { FakeProgressRepository } from '../../doubles/FakeProgressRepository';
import { complete } from '../../domain/progress/fixtures';

const saved = complete(['forest-1'], 2);
const gameWith = (repository: FakeProgressRepository) =>
  createTestGame(PlayerProgress.empty(), repository);

describe('Carregar progresso', () => {
  it('recupera o que foi salvo, sem aviso e sem regravar', async () => {
    const game = gameWith(new FakeProgressRepository(saved));
    await game.loadProgress.execute();
    expect(game.session.progress).toBe(saved);
    expect(game.log).toEqual([]);
    expect(game.repository.saves).toEqual([]);
  });

  it('na primeira visita grava o progresso vazio, sem aviso', async () => {
    const game = gameWith(new FakeProgressRepository(PlayerProgress.empty(), 'new'));
    await game.loadProgress.execute();
    expect(game.repository.saves).toHaveLength(1);
    expect(game.log).toEqual([]);
  });

  it('salvamento corrompido: começa do zero, grava e avisa', async () => {
    const game = gameWith(new FakeProgressRepository(PlayerProgress.empty(), 'corrupted'));
    await game.loadProgress.execute();
    expect(game.repository.saves).toHaveLength(1);
    expect(game.log).toEqual([{ type: 'SaveWarning', reason: 'corrupted' }]);
  });

  it('sem armazenamento: joga em memória e avisa', async () => {
    const game = gameWith(new FakeProgressRepository(PlayerProgress.empty(), 'memory'));
    await game.loadProgress.execute();
    expect(game.log).toEqual([{ type: 'SaveWarning', reason: 'memory' }]);
  });
});

describe('Apagar progresso', () => {
  it('volta ao zero e grava', async () => {
    const game = createTestGame(saved);
    expect((await game.resetProgress.execute()).ok).toBe(true);
    expect(game.session.progress.totalStars).toBe(0);
    expect(game.repository.saves.at(-1)?.totalStars).toBe(0);
    expect(game.types()).toEqual(['ProgressReset']);
  });

  it('é recusado no meio de uma fase', async () => {
    const game = createTestGame(saved);
    await game.play('forest-1');
    expect(await game.resetProgress.execute()).toEqual({ ok: false, error: 'level_in_progress' });
    expect(game.session.progress).toBe(saved);
  });
});
