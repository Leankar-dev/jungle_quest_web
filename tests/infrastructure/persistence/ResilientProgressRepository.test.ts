import { describe, expect, it, vi } from 'vitest';
import { MemoryProgressRepository } from '@infrastructure/persistence/MemoryProgressRepository';
import { ResilientProgressRepository } from '@infrastructure/persistence/ResilientProgressRepository';
import { FakeProgressRepository } from '../../doubles/FakeProgressRepository';
import { complete } from '../../domain/progress/fixtures';

const saved = complete(['forest-1'], 2);

function create() {
  const primary = new FakeProgressRepository(saved);
  const onFallback = vi.fn();
  const repository = new ResilientProgressRepository(
    primary,
    new MemoryProgressRepository(),
    onFallback,
  );
  return { primary, onFallback, repository };
}

describe('Salvamento com reserva em memória', () => {
  it('usa o armazenamento principal quando ele funciona', async () => {
    const { primary, repository, onFallback } = create();
    expect(await repository.load()).toEqual({ progress: saved, origin: 'saved' });
    await repository.save(saved);
    expect(primary.saves).toEqual([saved]);
    expect(onFallback).not.toHaveBeenCalled();
  });

  it('sem armazenamento, passa a usar memória e guarda o motivo', async () => {
    const { primary, repository, onFallback } = create();
    primary.loadError = new Error('navegação privada');
    expect(await repository.load()).toMatchObject({
      origin: 'memory',
      progress: { totalStars: 0 },
    });
    expect(onFallback).toHaveBeenCalledExactlyOnceWith(primary.loadError);
    await repository.save(saved);
    expect(primary.saves).toEqual([]);
  });

  it('falha ao salvar não é escondida', async () => {
    const { primary, repository } = create();
    await repository.load();
    primary.saveError = new Error('disco cheio');
    await expect(repository.save(saved)).rejects.toThrow('disco cheio');
  });
});
