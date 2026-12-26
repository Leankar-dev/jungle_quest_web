import { expect, type Page, test } from '@playwright/test';

/** O maior salto de volume aceito entre duas leituras: em 1,5 s de transição, cada uma muda pouco. */
const MAX_JUMP = 0.2;

interface Reading {
  readonly at: number;
  readonly context: string;
  /** Relógio do áudio: parado, nada soa, e os volumes lidos ainda não valem. */
  readonly clock: number;
  readonly gains: Readonly<Record<string, number>>;
}
interface HowlerInternals {
  readonly ctx: AudioContext | null;
  readonly _howls: readonly {
    readonly _loop: boolean;
    readonly _src: string;
    playing(): boolean;
    readonly _sounds: readonly { readonly _node?: { readonly gain?: AudioParam } }[];
  }[];
}
declare global {
  interface Window {
    audioReadings: Reading[];
    /** Quando a pessoa clicou pela primeira vez; ausente antes disso. */
    firstGesture?: number;
  }
}

/**
 * Lê o volume que de fato chega à placa de som. Entra como script da página: `page.evaluate` conta
 * como gesto da pessoa e liberaria o áudio antes da hora.
 */
async function listen(page: Page): Promise<void> {
  await page.addInitScript(() => {
    // O navegador de testes libera o som sozinho. Aqui ele espera o primeiro clique, como o comum.
    window.AudioContext = class extends AudioContext {
      constructor(options?: AudioContextOptions) {
        super(options);
        void super.suspend();
      }
      override resume(): Promise<void> {
        return window.firstGesture ? super.resume() : new Promise(() => undefined);
      }
    };
    window.audioReadings = [];
    const mark = (): void => {
      window.firstGesture = performance.now();
    };
    window.addEventListener('pointerdown', mark, { capture: true, once: true });
    let howler: HowlerInternals | null = null;
    const find = async (): Promise<void> => {
      const url = performance
        .getEntriesByType('resource')
        .find(({ name }) => name.includes('deps/howler'))?.name;
      if (!url) return;
      const module = (await import(url)) as { default: { Howler: HowlerInternals } };
      howler = module.default.Howler;
    };
    setInterval(() => {
      if (!howler) {
        void find();
        return;
      }
      const loops = howler._howls.filter((howl) => howl._loop);
      window.audioReadings.push({
        at: performance.now(),
        context: howler.ctx?.state ?? 'none',
        clock: howler.ctx?.currentTime ?? 0,
        gains: Object.fromEntries(
          loops.map((howl) => [
            howl._src.replace(/.*audio\//, ''),
            howl.playing() ? (howl._sounds[0]?._node?.gain?.value ?? 0) : 0,
          ]),
        ),
      });
    }, 30);
  });
}

/** Saltos bruscos de volume. Ignora leituras atrasadas: um quadro lento não é um corte no som. */
function jumpsIn(readings: readonly Reading[]): string[] {
  return readings.flatMap((reading, i) => {
    const before = readings[i - 1];
    if (!before || reading.at - before.at > 120 || reading.clock - before.clock > 0.12) return [];
    if (before.clock === 0 || reading.clock === before.clock) return [];
    return Object.entries(reading.gains).flatMap(([name, gain]) => {
      const previous = before.gains[name] ?? 0;
      return Math.abs(gain - previous) > MAX_JUMP
        ? [`${name}: ${previous.toFixed(2)} → ${gain.toFixed(2)}`]
        : [];
    });
  });
}

const readingsOf = (page: Page) => page.evaluate(() => window.audioReadings);

test('a música começa no primeiro gesto e troca sem corte, também no meio de outra transição', async ({
  page,
}) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  await listen(page);
  await page.goto('/?livre');
  await expect(page.getByRole('button', { name: /^(Jogar|Continuar)$/ })).toBeVisible();
  await page.waitForTimeout(2500);
  await page.getByRole('button', { name: /^(Jogar|Continuar)$/ }).click();
  await page.waitForTimeout(3500);
  await page.locator('button[data-world="desert"]').click();
  await page.getByRole('button', { name: /Colosso de Arenito/ }).click();
  await page.getByRole('button', { name: 'Jogar' }).click();
  await expect(page.getByRole('region', { name: 'Situação da partida' })).toBeVisible({
    timeout: 60_000,
  });
  await page.waitForTimeout(3000);
  // A pausa abaixa a música; sair logo depois interrompe essa transição.
  await page.keyboard.press('KeyP');
  await page.getByRole('button', { name: 'Sair para o mapa' }).click();
  await page.waitForTimeout(3000);

  const readings = await readingsOf(page);
  const gesture = await page.evaluate(() => window.firstGesture ?? 0);
  const waiting = readings.filter(({ at }) => at < gesture);
  expect(waiting.length).toBeGreaterThan(5);
  expect(waiting.flatMap(({ gains }) => Object.values(gains)).filter((gain) => gain > 0)).toEqual(
    [],
  );
  expect(readings.at(-1)?.context).toBe('running');
  expect(jumpsIn(readings)).toEqual([]);
  const last = readings.at(-1)?.gains ?? {};
  expect(last['music/menu.ogg']).toBeGreaterThan(0.5);
  expect(Object.entries(last).filter(([, gain]) => gain > 0)).toHaveLength(1);
  expect(readings.some(({ gains }) => (gains['music/boss.ogg'] ?? 0) > 0.5)).toBe(true);
  expect(problems).toEqual([]);
});
