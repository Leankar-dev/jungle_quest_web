import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '@application/events/EventBus';

interface TestEvents {
  Star: { readonly type: 'Star'; readonly total: number };
  Hurt: { readonly type: 'Hurt' };
}
const create = (onError = vi.fn()) => ({ onError, bus: new EventBus<TestEvents>(onError) });

describe('EventBus', () => {
  it('entrega o evento com seus dados só a quem escuta aquele tipo', () => {
    const { bus } = create();
    const star = vi.fn();
    const hurt = vi.fn();
    bus.on('Star', star);
    bus.on('Hurt', hurt);
    bus.publish({ type: 'Star', total: 3 });
    expect(star).toHaveBeenCalledExactlyOnceWith({ type: 'Star', total: 3 });
    expect(hurt).not.toHaveBeenCalled();
  });

  it('on() devolve a função que cancela a escuta', () => {
    const { bus } = create();
    const listener = vi.fn();
    const cancel = bus.on('Hurt', listener);
    cancel();
    cancel();
    bus.publish({ type: 'Hurt' });
    expect(listener).not.toHaveBeenCalled();
  });

  it('a mesma função registrada duas vezes tem cancelamentos independentes', () => {
    const { bus } = create();
    const listener = vi.fn();
    const cancelFirst = bus.on('Hurt', listener);
    bus.on('Hurt', listener);
    cancelFirst();
    bus.publish({ type: 'Hurt' });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('a falha de um ouvinte é registrada e não impede os outros', () => {
    const { bus, onError } = create();
    const failure = new Error('som quebrado');
    const next = vi.fn();
    bus.on('Hurt', () => {
      throw failure;
    });
    bus.on('Hurt', next);
    bus.publish({ type: 'Hurt' });
    expect(onError).toHaveBeenCalledExactlyOnceWith(failure, { type: 'Hurt' });
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('quem é cancelado durante a entrega não recebe mais o evento', () => {
    const { bus } = create();
    const second = vi.fn();
    bus.on('Hurt', () => {
      cancelSecond();
    });
    const cancelSecond = bus.on('Hurt', second);
    bus.publish({ type: 'Hurt' });
    expect(second).not.toHaveBeenCalled();
  });
});
