import { type PlayerFrame } from '@application/systems/player/PlayerController';
import { type Barrel } from '@application/systems/combat/Barrel';
import { type CrawlerFrame } from '@application/systems/combat/CrawlerActor';
import { type Launcher } from '@application/systems/combat/Launcher';
import { type Projectile } from '@application/systems/combat/ProjectilePool';
import { type AttackKind } from '@application/systems/boss/bossConfig';
import { type BossFight } from '@application/systems/boss/BossFight';
import { type BossFrame } from '@application/systems/boss/BossMover';
import { type Pillar } from '@application/systems/boss/Pillar';
import { type ShockWave } from '@application/systems/boss/ShockWave';
import { type Stone } from '@application/systems/boss/StonePool';
import { type CollapsingPlatform } from '@application/systems/world/CollapsingPlatform';
import { type Icicle } from '@application/systems/world/Icicle';
import { type Gust } from '@application/systems/world/wind';
import { type EntityId } from '@domain/shared/ids';

export interface CombatView {
  readonly crawlers: readonly { readonly id: EntityId; frameAt(alpha: number): CrawlerFrame }[];
  readonly barrels: readonly Pick<Barrel, 'element' | 'secondsBroken' | 'hasHeart'>[];
  readonly launchers: readonly Pick<Launcher, 'hazard' | 'muzzle' | 'warning'>[];
  readonly projectiles: { readonly items: readonly Readonly<Projectile>[] };
}

export interface WorldView {
  readonly gust: Gust;
  readonly collapsing: readonly Pick<CollapsingPlatform, 'platform' | 'phase' | 'secondsInPhase'>[];
  readonly icicles: readonly Pick<
    Icicle,
    'hazard' | 'phase' | 'secondsInPhase' | 'drop' | 'floorY'
  >[];
  lavaHeightAt(alpha: number): number | null;
  /** 0 a 1: quanto do gelo e da tempestade da segunda metade da luta já chegou. */
  readonly frost: number;
  readonly stormStrength: number;
}

export interface BossView extends Pick<BossFight, 'returnsStones'> {
  readonly attacks: ReadonlySet<AttackKind>;
  readonly brain: { readonly health: number };
  readonly mover: {
    readonly pillars: readonly Pick<Pillar, 'element' | 'phase' | 'risen' | 'secondsInPhase'>[];
  };
  readonly wave: Pick<ShockWave, 'center' | 'radiusAt'>;
  readonly stones: { readonly items: readonly Readonly<Stone>[] };
  frameAt(alpha: number): BossFrame;
}

/** O que o desenho pergunta ao jogo a cada quadro. Só leitura. */
export interface LevelView {
  readonly player: { frameAt(alpha: number): PlayerFrame };
  readonly combat: CombatView;
  readonly world: WorldView;
  readonly boss: BossView | null;
  /** O instante parado de um impacto: as animações também param. */
  readonly isFrozen: boolean;
  readonly isInvincible: boolean;
  readonly isPortalOpen: boolean;
  /** Desde que o objetivo foi cumprido: abre a tampa do baú. */
  readonly secondsSinceGoal: number | null;
  readonly activeCheckpoint: EntityId | null;
  isTaken(id: EntityId): boolean;
  /** Relógio do cenário, que move as plataformas. */
  secondsAt(alpha: number): number;
}
