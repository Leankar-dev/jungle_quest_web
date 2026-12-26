import { describe, expect, it, vi } from 'vitest';
import { type WorldId, WORLD_IDS } from '@domain/shared/ids';
import { SeededRandom } from '@infrastructure/system/SeededRandom';
import { BossBot } from '../../doubles/BossBot';
import { before, openLevel } from '../../doubles/openLevel';

vi.setConfig({ testTimeout: 60_000 });

const FIGHTS = 12;
const LIMIT_SECONDS = 600;

/** Doze lutas inteiras com este nível de acerto; médias em segundos de jogo e corações. */
async function simulate(world: WorldId, skill: number) {
  const id = `${world}-boss` as const;
  let [seconds, hurts, wins, target] = [0, 0, 0, 0];
  for (let seed = 1; seed <= FIGHTS; seed++) {
    const run = await openLevel(id, before(id), seed);
    target = run.game.session.attempt?.run.definition.targetSeconds ?? 0;
    run.game.events.on('LevelCompleted', ({ result }) => {
      wins++;
      seconds += result.seconds;
    });
    new BossBot(run.play, skill, new SeededRandom(seed * 7)).run(run.isOver, LIMIT_SECONDS);
    await run.game.settle();
    hurts += run.game.types().filter((type) => type === 'PlayerHurt').length;
    run.dispose();
  }
  return { wins, seconds: seconds / wins, hurts: hurts / FIGHTS, target };
}

/**
 * Rode com `npx vitest run bossBalance --silent=false` para ver a tabela. Os números entram em
 * docs/curva-de-dificuldade.md.
 */
describe('Equilíbrio dos chefes', () => {
  it.each(WORLD_IDS)('%s: errar custa tempo e corações, mas a luta cabe na meta', async (world) => {
    const casual = await simulate(world, 0.6);
    const skilled = await simulate(world, 0.9);
    const line = ({ wins, seconds, hurts }: typeof casual): string =>
      `${String(wins)}/${String(FIGHTS)} vitórias, ${seconds.toFixed(0)} s, ${hurts.toFixed(1)} golpes sofridos`;
    console.info(`${world}: 60% → ${line(casual)} | 90% → ${line(skilled)}`);

    expect(skilled.wins).toBe(FIGHTS);
    // Quem erra quatro em cada dez ainda vence quase sempre: o jogo é para todos.
    expect(casual.wins).toBeGreaterThanOrEqual(FIGHTS * 0.75);
    expect(casual.seconds).toBeGreaterThan(skilled.seconds);
    expect(casual.hurts).toBeGreaterThan(skilled.hurts);
    expect(casual.seconds).toBeLessThan(casual.target);
    // Curta demais, não daria para ver as duas metades.
    expect(skilled.seconds).toBeGreaterThan(20);
  });
});
