import { describe, expect, it, vi } from 'vitest';
import { FIXED_STEP_SECONDS, GameLoop } from '@application/loop/GameLoop';
import { ManualScheduler } from '../../doubles/ManualScheduler';

function createLoop() {
  const scheduler = new ManualScheduler();
  const update = vi.fn<(deltaSeconds: number) => void>();
  const render = vi.fn<(alpha: number) => void>();
  const loop = new GameLoop({ scheduler, update, render });
  return { scheduler, update, render, loop };
}

describe('Laço do jogo', () => {
  it('o primeiro quadro só marca a hora: ainda não passou tempo', () => {
    const { loop, scheduler, update, render } = createLoop();
    loop.start();
    scheduler.frame(5000);
    expect(update).not.toHaveBeenCalled();
    expect(render).toHaveBeenCalledExactlyOnceWith(0);
  });

  it('um quadro de 0,1 s executa 6 passos iguais de 1/60 s', () => {
    const { loop, scheduler, update } = createLoop();
    loop.start();
    scheduler.frame(0);
    scheduler.frame(100);
    expect(update.mock.calls).toEqual(Array.from({ length: 6 }, () => [FIXED_STEP_SECONDS]));
  });

  it.each([30, 60, 144])('a %i Hz, um segundo tem 60 passos', (hz) => {
    const { loop, scheduler, update } = createLoop();
    loop.start();
    for (let i = 0; i <= hz; i++) scheduler.frame((i * 1000) / hz);
    expect(update).toHaveBeenCalledTimes(60);
  });

  it('uma pausa longa não dispara a "espiral da morte": no máximo 0,25 s por quadro', () => {
    const { loop, scheduler, update } = createLoop();
    loop.start();
    scheduler.frame(0);
    scheduler.frame(60_000);
    expect(update).toHaveBeenCalledTimes(15);
  });

  it('a sobra de tempo vira a interpolação do desenho', () => {
    const { loop, scheduler, update, render } = createLoop();
    loop.start();
    scheduler.frame(0);
    scheduler.frame(25);
    expect(update).toHaveBeenCalledTimes(1);
    expect(render.mock.lastCall?.[0]).toBeCloseTo(0.5);
  });

  it('pausado não simula nem pede quadros; ao retomar, o tempo parado não conta', () => {
    const { loop, scheduler, update } = createLoop();
    loop.start();
    scheduler.frame(0);
    loop.pause();
    expect(scheduler.pendingFrames).toBe(0);

    loop.resume();
    scheduler.frame(10_000);
    scheduler.frame(10_050);
    expect(update).toHaveBeenCalledTimes(3);
  });

  it('pausar no meio de um quadro interrompe os passos restantes', () => {
    const { loop, scheduler, update } = createLoop();
    update.mockImplementation(() => {
      loop.pause();
    });
    loop.start();
    scheduler.frame(0);
    scheduler.frame(100);
    expect(update).toHaveBeenCalledTimes(1);
    expect(scheduler.pendingFrames).toBe(0);
  });

  it('iniciar ou retomar duas vezes não cria dois laços', () => {
    const { loop, scheduler, update } = createLoop();
    loop.start();
    loop.start();
    loop.resume();
    expect(scheduler.pendingFrames).toBe(1);

    update.mockImplementationOnce(() => {
      loop.pause();
      loop.resume();
    });
    scheduler.frame(0);
    scheduler.frame(20);
    expect(scheduler.pendingFrames).toBe(1);
  });

  it('parar encerra, e retomar só vale para quem está pausado', () => {
    const { loop, scheduler } = createLoop();
    loop.start();
    loop.stop();
    loop.resume();
    expect(scheduler.pendingFrames).toBe(0);
    loop.start();
    expect(scheduler.pendingFrames).toBe(1);
  });

  it('mais devagar, dá menos passos por segundo, todos do mesmo tamanho', () => {
    const { loop, scheduler, update } = createLoop();
    loop.speed = 0.8;
    loop.start();
    for (let i = 0; i <= 60; i++) scheduler.frame((i * 1000) / 60);
    expect(update).toHaveBeenCalledTimes(48);
    expect(update).toHaveBeenLastCalledWith(FIXED_STEP_SECONDS);
  });
});
