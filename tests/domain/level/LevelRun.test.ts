import { describe, expect, it } from 'vitest';
import { entityId } from '@domain/shared/ids';
import { vec3 } from '@domain/shared/Vec3';
import { collectFragments, startWith } from './fixtures';

const [a, b, c] = [entityId('a'), entityId('b'), entityId('c')];

describe('Objetivos', () => {
  it('chegar ao portal: conclui ao tocar no portal', () => {
    const run = startWith({ type: 'reach_portal' });
    expect(run.status).toBe('in_progress');
    expect(run.isPortalOpen).toBe(true);
    expect(run.reachPortal().status).toBe('completed');
  });

  it('achar chaves: o portal só funciona com todas elas', () => {
    const twoKeys = startWith({ type: 'collect_keys', required: 3 }).collectKey(a).collectKey(b);
    expect(twoKeys.isPortalOpen).toBe(false);
    expect(twoKeys.reachPortal().status).toBe('in_progress');

    const allKeys = twoKeys.collectKey(c);
    expect(allKeys.isPortalOpen).toBe(true);
    expect(allKeys.status).toBe('in_progress');
    expect(allKeys.reachPortal().status).toBe('completed');
  });

  it('tocar no portal fechado não vale depois que ele abre', () => {
    const run = startWith({ type: 'collect_keys', required: 1 }).reachPortal().collectKey(a);
    expect(run.status).toBe('in_progress');
  });

  it('a mesma chave não conta duas vezes', () => {
    const run = startWith({ type: 'collect_keys', required: 2 }).collectKey(a).collectKey(a);
    expect(run.isPortalOpen).toBe(false);
  });

  it('derrotar inimigos: conclui no último, sem contar o mesmo duas vezes', () => {
    const run = startWith({ type: 'defeat_enemies', required: 2 }).defeatEnemy(a).defeatEnemy(a);
    expect(run.status).toBe('in_progress');
    expect(run.defeatEnemy(b)).toMatchObject({ status: 'completed', enemiesDefeated: 2 });
  });

  it('sobreviver: conclui quando o tempo se completa', () => {
    const run = startWith({ type: 'survive', seconds: 90 }).tick(89.9);
    expect(run.status).toBe('in_progress');
    expect(run.tick(0.1).status).toBe('completed');
  });

  it('abrir o baú: conclui ao abrir', () => {
    expect(startWith({ type: 'open_chest' }).tick(999).openChest().status).toBe('completed');
  });

  it('abrir o baú com limite: falha quando os 75 s acabam', () => {
    const run = startWith({ type: 'open_chest', timeLimitSeconds: 75 });
    expect(run.tick(74.9).openChest().status).toBe('completed');
    expect(run.tick(75).status).toBe('failed');
    expect(run.tick(75).openChest().status).toBe('failed');
  });

  it('derrotar o chefe: conclui com a derrota dele', () => {
    expect(startWith({ type: 'defeat_boss' }).defeatBoss().status).toBe('completed');
  });

  it('só o objetivo da fase conta: o baú não conclui uma fase de portal', () => {
    expect(startWith({ type: 'reach_portal' }).openChest().status).toBe('in_progress');
    expect(startWith({ type: 'defeat_boss' }).reachPortal().status).toBe('in_progress');
  });

  it.each([0, 1.5])('recusa um objetivo impossível de contar (%s chaves)', (required) => {
    expect(() => startWith({ type: 'collect_keys', required })).toThrow(RangeError);
  });

  it('recusa sobrevivência sem duração', () => {
    expect(() => startWith({ type: 'survive', seconds: 0 })).toThrow(RangeError);
  });
});

describe('Andamento da fase', () => {
  const run = startWith({ type: 'reach_portal' });

  it('soma tempo, fragmentos e dano sofrido', () => {
    const later = collectFragments(run, 5).tick(1.5).tick(2).recordDamage(1).recordDamage(2);
    expect(later).toMatchObject({ elapsedSeconds: 3.5, fragments: 5, heartsLost: 3 });
  });

  it('o mesmo fragmento não conta duas vezes', () => {
    expect(run.collectFragment(a).collectFragment(a).fragments).toBe(1);
  });

  it('guarda o último checkpoint ativado', () => {
    expect(run.checkpoint).toBeNull();
    const first = { id: a, position: vec3(1, 0, 0) };
    const second = { id: b, position: vec3(9, 0, 0) };
    expect(run.activateCheckpoint(first).activateCheckpoint(second).checkpoint).toBe(second);
  });

  it('fase encerrada não muda mais', () => {
    const done = run.reachPortal();
    const checkpoint = { id: a, position: vec3(0, 0, 0) };
    expect(done.tick(5).recordDamage(1).collectFragment(a).activateCheckpoint(checkpoint)).toBe(
      done,
    );
  });
});
