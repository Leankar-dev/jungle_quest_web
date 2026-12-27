import { describe, expect, it, vi } from 'vitest';
import { OfflineClient } from '@infrastructure/offline/OfflineClient';

type Worker = Pick<ServiceWorker, 'state'>;

async function open(waiting: Worker | null, active: Worker | null, controlled: boolean) {
  const registration = Object.assign(new EventTarget(), { waiting, active, installing: null });
  const container = Object.assign(new EventTarget(), {
    controller: controlled ? active : null,
    register: () => Promise.resolve(registration),
  });
  const onUpdateReady = vi.fn();
  const client = new OfflineClient(container as unknown as ServiceWorkerContainer, onUpdateReady);
  await client.register('sw.js');
  return onUpdateReady;
}

describe('Aviso de versão nova', () => {
  it('aparece quando uma versão espera e outra está em uso', async () => {
    expect(await open({ state: 'installed' }, { state: 'activated' }, true)).toHaveBeenCalledOnce();
  });

  it.each([
    ['nada à espera', null, { state: 'activated' }, true],
    ['nenhuma em uso ainda', { state: 'installed' }, null, false],
    ['a primeira, já assumindo a página', { state: 'activating' }, { state: 'activating' }, true],
  ] as const)('não aparece: %s', async (_name, waiting, active, controlled) => {
    expect(await open(waiting, active, controlled)).not.toHaveBeenCalled();
  });
});
