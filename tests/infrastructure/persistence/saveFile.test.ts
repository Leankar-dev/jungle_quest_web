import { describe, expect, it } from 'vitest';
import { decodeSave, encodeSave, type Migration } from '@infrastructure/persistence/saveFile';
import { PlayerProgress } from '@domain/progress/PlayerProgress';
import { complete } from '../../domain/progress/fixtures';

const progress = complete(['forest-1'], 3, complete(['forest-2'], 1)).grantAchievements([
  'first_steps',
]);
const valid = () => encodeSave(progress, 1000);

describe('Formato do salvamento', () => {
  it('gravar e ler devolve o mesmo progresso, mesmo passando por JSON', () => {
    const raw: unknown = JSON.parse(JSON.stringify(valid()));
    expect(decodeSave(raw)).toEqual({ ok: true, value: progress });
    expect(decodeSave(encodeSave(PlayerProgress.empty(), 0))).toEqual({
      ok: true,
      value: PlayerProgress.empty(),
    });
  });

  it.each<[string, unknown]>([
    ['nulo', null],
    ['texto', 'oi'],
    ['lista', []],
    ['sem versão', { ...valid(), version: undefined }],
    ['versão zero', { ...valid(), version: 0 }],
    ['fase inexistente', { ...valid(), levels: { 'forest-9': {} } }],
    [
      'tempo negativo',
      { ...valid(), levels: { 'forest-1': { exploration: true, mastery: true, seconds: -1 } } },
    ],
    [
      'estrela que não é verdadeiro/falso',
      { ...valid(), levels: { 'forest-1': { exploration: 3, mastery: true, seconds: 9 } } },
    ],
    ['fases em formato errado', { ...valid(), levels: { 'forest-1': null } }],
    ['sem estatísticas', { ...valid(), stats: undefined }],
    [
      'estatística fracionada',
      { ...valid(), stats: { fragments: 1.5, enemiesDefeated: 0, flawlessCompletions: 0 } },
    ],
    ['conquista inexistente', { ...valid(), achievements: ['hacker'] }],
    ['conquistas em formato errado', { ...valid(), achievements: 'first_steps' }],
  ])('recusa dado corrompido: %s', (_name, raw) => {
    expect(decodeSave(raw)).toEqual({ ok: false, error: 'corrupted' });
  });

  it('não confunde salvamento de uma versão futura com corrompido', () => {
    expect(decodeSave({ ...valid(), version: 99 })).toEqual({ ok: false, error: 'newer_version' });
  });

  it('aplica as migrações em sequência, a partir da versão gravada', () => {
    const { stats, ...withoutStats } = valid();
    const migrations: Migration[] = [
      (old) => ({ ...old, total: 7 }),
      ({ total, ...old }) => ({ ...old, stats: { ...stats, fragments: total } }),
    ];
    const fromV1 = decodeSave({ ...withoutStats, version: 1 }, migrations);
    expect(fromV1).toMatchObject({ ok: true, value: { stats: { fragments: 7 } } });
    const fromV2 = decodeSave({ ...withoutStats, version: 2, total: 9 }, migrations);
    expect(fromV2).toMatchObject({ ok: true, value: { stats: { fragments: 9 } } });
  });

  it('migração que falha conta como corrompido', () => {
    const broken: Migration = () => {
      throw new Error('campo ausente');
    };
    expect(decodeSave(valid(), [broken])).toEqual({ ok: false, error: 'corrupted' });
  });
});
