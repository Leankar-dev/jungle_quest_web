import { type CombatCue, type Footing, type WorldCue } from '@application/events/GameEvent';
import { type Rgb, type WorldTheme } from '../themes/WorldTheme';
import { type Burst } from './ParticlePool';

export interface CueBursts {
  readonly spark?: Burst;
  readonly smoke?: Burst;
}

/** Valores acima de 1 passam do branco e ganham brilho no pós-processamento. */
const sparks = (count: number, color: Burst['color'], speed = 5): Burst => ({
  count,
  color,
  speed,
  lift: 1.5,
  gravity: 12,
  seconds: 0.4,
  size: [0.22, 0.05],
});
const dust = (count: number, color: Burst['color'], size = 0.9): Burst => ({
  count,
  color,
  speed: 1.4,
  lift: 0.5,
  gravity: 0,
  seconds: 0.7,
  size: [size * 0.4, size],
});

type AnyCue = CombatCue | WorldCue;

export const burstsOf = ({ energy, warning }: WorldTheme): Partial<Record<AnyCue, CueBursts>> => ({
  enemy_hit: { spark: sparks(14, [3, 2.2, 1]) },
  enemy_defeated: { spark: sparks(10, energy, 3), smoke: dust(9, [0.3, 0.33, 0.26], 1.2) },
  player_hit: { spark: sparks(10, [3, 0.5, 0.35]) },
  // Altas e espalhadas: o corpo do jogador não pode esconder o aviso.
  crawler_warning: { spark: { ...sparks(14, warning.spark, 3.5), lift: 3.5, size: [0.35, 0.1] } },
  launcher_warning: { spark: sparks(5, energy, 1.5) },
  projectile_burst: {
    spark: sparks(8, energy, 3),
    smoke: dust(4, [0.3, 0.33, 0.26], 0.7),
  },
  barrel_broken: { smoke: dust(8, [0.35, 0.26, 0.17]) },
  icicle_crack: { smoke: dust(4, [0.7, 0.8, 0.9], 0.6) },
  icicle_shatter: { spark: sparks(16, [0.7, 1.3, 1.8], 4), smoke: dust(7, [0.7, 0.8, 0.9], 1.2) },
  platform_shake: { smoke: dust(6, [0.3, 0.25, 0.22], 1) },
  platform_fall: { smoke: dust(10, [0.3, 0.25, 0.22], 1.8) },
  quicksand_step: { smoke: dust(4, [0.55, 0.4, 0.26], 0.8) },
  lava_burn: { spark: sparks(22, [3.4, 1.1, 0.25], 5), smoke: dust(6, [0.12, 0.1, 0.1], 1.4) },
  boss_rise: { smoke: dust(26, [0.34, 0.29, 0.24], 3.2) },
  boss_slam: { spark: sparks(18, warning.spark, 6), smoke: dust(18, [0.36, 0.31, 0.26], 2.4) },
  boss_throw: { spark: sparks(8, energy, 3) },
  // Poucas e brancas no ricochete; muitas e da cor do núcleo quando o golpe entra.
  boss_blocked: { spark: { ...sparks(9, [2.4, 2.4, 2.6], 6), seconds: 0.25 } },
  boss_stunned: { spark: sparks(26, energy, 6) },
  boss_hit: { spark: { ...sparks(30, energy, 8), size: [0.32, 0.06] } },
  boss_death: { spark: sparks(40, energy, 9), smoke: dust(26, [0.34, 0.31, 0.28], 3.4) },
  stone_burst: { spark: sparks(12, energy, 5), smoke: dust(8, [0.32, 0.29, 0.26], 1.6) },
  stone_returned: { spark: sparks(24, [3, 2.6, 1.6], 7) },
  pillar_broken: { smoke: dust(24, [0.52, 0.42, 0.32], 3) },
  pillar_rise: { smoke: dust(14, [0.52, 0.42, 0.32], 2.2) },
  chest_open: { spark: { ...sparks(36, [3.2, 2, 0.5], 3), lift: 5, seconds: 0.9 } },
  portal_open: { spark: sparks(30, energy, 6) },
  crawler_emerge: { smoke: dust(12, [0.5, 0.42, 0.34], 1.6) },
});

/** Só quem corre levanta poeira, em m/s. */
export const DUSTY_SPEED = 3.2;
const DUST_OF: Readonly<Record<Footing, Rgb>> = {
  soil: [0.3, 0.26, 0.19],
  sand: [0.62, 0.47, 0.32],
  snow: [0.78, 0.84, 0.92],
  stone: [0.36, 0.33, 0.31],
  ice: [0.7, 0.8, 0.9],
};
export const stepDust = (footing: Footing): Burst => ({
  ...dust(2, DUST_OF[footing], 0.42),
  speed: 0.5,
  seconds: 0.55,
});
/** O pouso informa o contato: maior que o passo, e para os lados. */
export const landDust = (footing: Footing): Burst => ({
  ...dust(9, DUST_OF[footing], 0.8),
  speed: 1.9,
  lift: 0.15,
});
export const collectGlow = (color: Rgb): Burst => ({
  ...sparks(9, color, 2),
  gravity: 2,
  seconds: 0.55,
  size: [0.2, 0.03],
});
export const GOLD: Rgb = [3, 2.1, 0.6];
export const ROSE: Rgb = [3, 0.6, 0.7];
