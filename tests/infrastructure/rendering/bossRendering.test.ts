import { describe, expect, it } from 'vitest';
import { ATTACK_SECONDS, BOSS } from '@application/systems/boss/bossConfig';
import { type BossFrame } from '@application/systems/boss/BossMover';
import { rampHeight } from '@application/levels/surfaces';
import { entityId } from '@domain/shared/ids';
import { vec3 } from '@domain/shared/Vec3';
import { rampBox } from '@infrastructure/levels/rampBox';
import { golemPose } from '@infrastructure/rendering/characters/golemPose';
import { changesArena, levelRequests } from '@infrastructure/rendering/levels/levelAssets';
import { themeOf } from '@infrastructure/rendering/themes/themes';
import { loadLayout } from '../../doubles/openLevel';

const ASSETS = new Set(
  Object.keys(import.meta.glob('/assets/**/*.{glb,webp,hdr}')).map((path) =>
    path.replace('/assets/', ''),
  ),
);
const frame = (change: Partial<BossFrame>): BossFrame => ({
  position: vec3(0, 0, 0),
  facing: 0,
  speed: 0,
  phase: 'walking',
  secondsInPhase: 0,
  attack: null,
  risen: 1,
  ...change,
});

describe('Animação do chefe', () => {
  it.each([
    ['slam', 'attack_slam', 1.15],
    ['throw', 'attack_throw', 1],
  ] as const)('%s: o clipe chega ao impacto junto com a regra', (attack, clip, impact) => {
    const { warning } = ATTACK_SECONDS[attack];
    expect(warning).toBe(impact);
    const before = golemPose(frame({ phase: 'warning', secondsInPhase: warning, attack }), 9);
    const after = golemPose(frame({ phase: 'recovering', secondsInPhase: 0, attack }), 9);
    expect(before).toEqual({ clip, time: impact, timeScale: 0 });
    expect(after).toEqual(before);
  });

  it('levanta-se e então ruge; atordoado, o golpe recebido aparece', () => {
    const at = (change: Partial<BossFrame>, sinceHit = 9) => golemPose(frame(change), sinceHit);
    expect(at({ phase: 'arriving', secondsInPhase: 0.5 }).clip).toBe('idle');
    expect(at({ phase: 'arriving', secondsInPhase: BOSS.riseSeconds + 1 })).toMatchObject({
      clip: 'roar',
      time: expect.closeTo(1, 5) as number,
    });
    expect(at({ phase: 'enraging', secondsInPhase: 1 })).toMatchObject({ clip: 'roar', time: 1 });
    expect(at({ phase: 'stunned' }).clip).toBe('stunned');
    expect(at({ phase: 'stunned' }, 0.1)).toMatchObject({ clip: 'hit', time: 0.1 });
    expect(at({ phase: 'defeated', secondsInPhase: 2 }).clip).toBe('death');
  });

  it('os passos acompanham a velocidade, e a investida corre', () => {
    const at = (change: Partial<BossFrame>) => golemPose(frame(change), 9);
    expect(at({}).clip).toBe('idle');
    expect(at({ speed: 3 }).timeScale).toBeGreaterThan(at({ speed: 1.5 }).timeScale);
    const charge = { attack: 'charge' } as const;
    expect(at({ ...charge, phase: 'warning' }).clip).toBe('walk');
    expect(at({ ...charge, phase: 'attacking' }).timeScale).toBeGreaterThan(3);
    expect(at({ ...charge, phase: 'recovering' }).clip).toBe('idle');
  });
});

describe('Arquivos das fases novas', () => {
  it.each(['forest', 'desert', 'ice', 'volcano'] as const)(
    '%s: a especial e o chefe só pedem arquivos que existem',
    async (world) => {
      for (const slot of ['special', 'boss'] as const) {
        const layout = await loadLayout(`${world}-${slot}`);
        const paths = levelRequests(layout, themeOf(world, layout.storm)).map(({ path }) => path);
        expect(paths.filter((path) => !ASSETS.has(path))).toEqual([]);
        expect(new Set(paths).size).toBe(paths.length);
        const own = slot === 'boss' ? `boss_golem_${world}` : 'treasure_chest';
        expect(paths.some((path) => path.includes(own))).toBe(true);
      }
    },
  );

  it('só o deserto traz a tempestade no meio da luta', async () => {
    expect(changesArena(await loadLayout('desert-boss'), 'sandstorm')).toBe(true);
    expect(changesArena(await loadLayout('ice-boss'), 'sandstorm')).toBe(false);
    expect(changesArena(await loadLayout('desert-3'), 'sandstorm')).toBe(false);
  });
});

describe('Ladeira', () => {
  it.each([
    [vec3(2, 10, -5), vec3(2, 2, -25)],
    [vec3(2, 10, -25), vec3(2, 2, -5)],
  ])('a face de cima da caixa passa pelas duas pontas', (top, bottom) => {
    const ramp = { id: entityId('r'), top, bottom, width: 6 };
    const { position, size, tilt } = rampBox(ramp);
    // Ponto da face de cima, a `along` metros do centro.
    const onTop = (along: number) => ({
      y: position.y + (Math.cos(tilt) * size.y) / 2 - Math.sin(tilt) * along,
      z: position.z + (Math.sin(tilt) * size.y) / 2 + Math.cos(tilt) * along,
    });
    for (const along of [-size.z / 2 + 0.01, 0, size.z / 2 - 0.01]) {
      const { y, z } = onTop(along);
      expect(rampHeight(ramp, 2, z)).toBeCloseTo(y, 5);
    }
  });
});
