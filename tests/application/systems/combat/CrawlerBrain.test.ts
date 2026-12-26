import { describe, expect, it } from 'vitest';
import { CRAWLER } from '@application/systems/combat/combatConfig';
import {
  CrawlerBrain,
  type CrawlerSenses,
  type CrawlerState,
} from '@application/systems/combat/CrawlerBrain';

const STEP = 1 / 60;
const NOTHING: CrawlerSenses = { seesPlayer: false, inReach: false, mustGiveUp: false };
const SEES: CrawlerSenses = { ...NOTHING, seesPlayer: true };
const IN_REACH: CrawlerSenses = { ...SEES, inReach: true };

function run(brain: CrawlerBrain, seconds: number, senses: CrawlerSenses): void {
  for (let i = 0; i < Math.round(seconds / STEP); i++) brain.update(STEP, senses);
}

/** Avança com estes sentidos até o estado mudar e devolve quanto demorou. */
function secondsUntil(brain: CrawlerBrain, state: CrawlerState, senses: CrawlerSenses): number {
  for (let steps = 1; steps < 600; steps++) {
    brain.update(STEP, senses);
    if (brain.state === state) return steps * STEP;
  }
  throw new Error(`nunca chegou a ${state}; parou em ${brain.state}`);
}

function brainIn(state: 'chase' | 'windup' | 'lunge' | 'recover'): CrawlerBrain {
  const brain = new CrawlerBrain();
  secondsUntil(brain, 'chase', SEES);
  if (state !== 'chase') secondsUntil(brain, state, IN_REACH);
  return brain;
}

describe('CrawlerBrain', () => {
  it('sem ver ninguém, patrulha para sempre', () => {
    const brain = new CrawlerBrain();
    run(brain, 30, NOTHING);
    expect(brain.state).toBe('patrol');
  });

  it('percebe assim que vê e, depois do susto, persegue', () => {
    const brain = new CrawlerBrain();
    brain.update(STEP, SEES);
    expect(brain.state).toBe('notice');
    expect(secondsUntil(brain, 'chase', SEES)).toBeCloseTo(CRAWLER.noticeSeconds, 1);
  });

  it('ao alcance, avisa por 0,28 s antes do bote, que acerta em 0,40 s', () => {
    const brain = brainIn('chase');
    brain.update(STEP, IN_REACH);
    expect(brain.state).toBe('windup');
    const warning = secondsUntil(brain, 'lunge', IN_REACH);
    expect(warning).toBeGreaterThanOrEqual(0.28 - 1e-9);
    expect(warning).toBeLessThan(0.28 + STEP);
    expect(CRAWLER.windupSeconds + CRAWLER.strikeSeconds).toBeCloseTo(0.4);
  });

  it('o aviso não é cancelado se o jogador fugir: ele erra o bote', () => {
    const brain = brainIn('windup');
    secondsUntil(brain, 'lunge', NOTHING);
    secondsUntil(brain, 'recover', NOTHING);
    expect(brain.state).toBe('recover');
  });

  it('recupera por 0,6 s e volta a perseguir', () => {
    const brain = brainIn('recover');
    expect(secondsUntil(brain, 'chase', SEES)).toBeCloseTo(0.6, 1);
  });

  it('perde o alvo só depois de 3 s sem vê-lo', () => {
    const brain = brainIn('chase');
    run(brain, 2.9, NOTHING);
    expect(brain.state).toBe('chase');
    brain.update(STEP, SEES);
    run(brain, 2.9, NOTHING);
    expect(brain.state).toBe('chase');
    run(brain, 0.2, NOTHING);
    expect(brain.state).toBe('patrol');
  });

  it('longe demais da sua área, desiste mesmo vendo o jogador, e não volta a perceber', () => {
    const brain = brainIn('chase');
    run(brain, 1, { ...SEES, mustGiveUp: true });
    expect(brain.state).toBe('patrol');
  });

  it.each(['chase', 'windup', 'lunge', 'recover'] as const)(
    'um golpe interrompe %s e depois ele persegue',
    (state) => {
      const brain = brainIn(state);
      brain.hurt();
      expect(brain.state).toBe('hurt');
      expect(secondsUntil(brain, 'chase', NOTHING)).toBeCloseTo(CRAWLER.staggerSeconds, 1);
    },
  );

  it('sem jogador para perseguir, volta à patrulha ao se recuperar', () => {
    const gone = { ...NOTHING, mustGiveUp: true };
    const hurt = new CrawlerBrain();
    hurt.hurt();
    run(hurt, 1, gone);
    expect(hurt.state).toBe('patrol');
    const recovering = brainIn('recover');
    run(recovering, 1, gone);
    expect(recovering.state).toBe('patrol');
  });

  it('morto, não reage a mais nada', () => {
    const brain = brainIn('chase');
    brain.die();
    brain.hurt();
    run(brain, 5, IN_REACH);
    expect(brain.state).toBe('dead');
  });
});
