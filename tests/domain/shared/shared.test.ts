import { describe, expect, it } from 'vitest';
import { entityId, LEVEL_IDS, levelIdOf, parseLevelId, worldOf } from '@domain/shared/ids';
import { err, ok } from '@domain/shared/Result';
import { vec3 } from '@domain/shared/Vec3';

describe('Result', () => {
  it('carrega o valor no sucesso e o motivo na falha', () => {
    expect(ok(3)).toEqual({ ok: true, value: 3 });
    expect(err('sem_vidas')).toEqual({ ok: false, error: 'sem_vidas' });
  });
});

describe('Identificadores', () => {
  it('o jogo tem 20 fases, todas com IDs diferentes', () => {
    expect(LEVEL_IDS).toHaveLength(20);
    expect(new Set(LEVEL_IDS).size).toBe(20);
  });

  it('reconhece o ID de uma fase existente', () => {
    expect(parseLevelId('forest-special')).toEqual({ ok: true, value: 'forest-special' });
  });

  it('recusa o ID de uma fase que não existe', () => {
    expect(parseLevelId('forest-4')).toEqual({ ok: false, error: 'unknown_level' });
  });

  it('sabe a que mundo cada fase pertence', () => {
    expect(worldOf('volcano-boss')).toBe('volcano');
    expect(worldOf(levelIdOf('ice', '2'))).toBe('ice');
  });

  it('não aceita entidade sem identificação', () => {
    expect(entityId('crawler-1')).toBe('crawler-1');
    expect(() => entityId('')).toThrow(RangeError);
  });
});

describe('Vec3', () => {
  it('guarda as três coordenadas', () => {
    expect(vec3(1, 2, 3)).toEqual({ x: 1, y: 2, z: 3 });
  });
});
