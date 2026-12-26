import { type PlayerFrame } from '@application/systems/player/PlayerController';
import { type Barrel } from '@application/systems/combat/Barrel';
import { type CrawlerFrame } from '@application/systems/combat/CrawlerActor';
import { type Launcher } from '@application/systems/combat/Launcher';
import { type Projectile } from '@application/systems/combat/ProjectilePool';
import { type EntityId } from '@domain/shared/ids';

export interface CombatView {
  readonly crawlers: readonly { readonly id: EntityId; frameAt(alpha: number): CrawlerFrame }[];
  readonly barrels: readonly Pick<Barrel, 'element' | 'secondsBroken' | 'hasHeart'>[];
  readonly launchers: readonly Pick<Launcher, 'hazard' | 'muzzle' | 'warning'>[];
  readonly projectiles: { readonly items: readonly Readonly<Projectile>[] };
}

/** O que o desenho pergunta ao jogo a cada quadro. Só leitura. */
export interface LevelView {
  readonly player: { frameAt(alpha: number): PlayerFrame };
  readonly combat: CombatView;
  /** O instante parado de um impacto: as animações também param. */
  readonly isFrozen: boolean;
  readonly isInvincible: boolean;
  readonly isPortalOpen: boolean;
  readonly activeCheckpoint: EntityId | null;
  isTaken(id: EntityId): boolean;
  /** Relógio do cenário, que move as plataformas. */
  secondsAt(alpha: number): number;
}
