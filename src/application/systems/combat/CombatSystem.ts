import { type CombatCue, type GameEventBus } from '@application/events/GameEvent';
import { type LevelLayout } from '@application/levels/LevelLayout';
import { type PhysicsPort } from '@application/ports/PhysicsPort';
import { type RandomSource } from '@application/ports/RandomSource';
import { type CrawlerHitSource } from '@domain/combat/Crawler';
import { type EntityId } from '@domain/shared/ids';
import { type Vec3 } from '@domain/shared/Vec3';
import { type PlayerController } from '../player/PlayerController';
import { Barrel } from './Barrel';
import { AXE, BARREL, CRAWLER, IMPACT, PLAYER_BODY, PROJECTILE } from './combatConfig';
import { CrawlerActor } from './CrawlerActor';
import {
  axeArea,
  crawlerBody,
  type EnemyHitTest,
  isStomp,
  lungeArea,
  pushOut,
  touches,
  touchesPlayer,
} from './hitAreas';
import { Launcher } from './Launcher';
import { type Projectile, ProjectilePool } from './ProjectilePool';
import { Strike } from './Strike';

export interface CombatOptions {
  readonly layout: LevelLayout;
  readonly physics: PhysicsPort;
  readonly events: GameEventBus;
  readonly random: RandomSource;
  readonly player: PlayerController;
  readonly onEnemyDefeated: (id: EntityId) => void;
  /** `from` é de onde veio o golpe. */
  readonly hurtPlayer: (from: Vec3) => void;
  /** Devolve se o coração foi usado; com a vida cheia, ele fica no chão. */
  readonly healPlayer: () => boolean;
}

/** Golpes entre jogador, rastejantes, projéteis e barris. */
export class CombatSystem {
  readonly crawlers: readonly CrawlerActor[];
  readonly launchers: readonly Launcher[];
  readonly projectiles = new ProjectilePool();
  readonly barrels: readonly Barrel[];
  private readonly axe = new Strike();
  private swing: number | null = null;
  /** Rastejantes cujo bote atual já acertou. */
  private readonly landed = new Set<EntityId>();
  private feetBefore: Vec3;
  private freezeLeft = 0;
  private seconds = 0;
  private hasSummoned = false;

  constructor(private readonly options: CombatOptions) {
    const { layout, physics, random, player } = options;
    this.crawlers = layout.enemies.map((spawn) => new CrawlerActor(physics, random, spawn));
    this.launchers = layout.hazards.flatMap((hazard) =>
      hazard.kind === 'launcher' ? [new Launcher(hazard)] : [],
    );
    this.barrels = layout.breakables.map((element) => new Barrel(element));
    this.feetBefore = player.motor.state.position;
  }

  /** Congelado pelo impacto? Cada chamada gasta um passo da pausa. */
  takeFreeze(deltaSeconds: number): boolean {
    if (this.freezeLeft <= 0) return false;
    this.freezeLeft -= deltaSeconds;
    for (const crawler of this.crawlers) crawler.hold();
    this.projectiles.hold();
    return true;
  }

  /** `playerActive` falso: caído ou comemorando. Ninguém o persegue, e ele não golpeia. */
  update(deltaSeconds: number, playerActive: boolean): void {
    const { player } = this.options;
    const target = playerActive ? player.motor.state.position : null;
    this.updateCrawlers(deltaSeconds, target);
    this.keepApart();
    if (target) {
      // O pulo na cabeça vem primeiro: quem acertou por cima não pode ser ferido no mesmo passo.
      this.resolveStomps(target);
      this.resolveAxe(target);
      this.resolveLunges(target);
      this.pushPlayerOut(target);
    }
    this.updateProjectiles(deltaSeconds, target);
    this.updateBarrels(deltaSeconds, target);
    this.feetBefore = player.motor.state.position;
  }

  /** Algo caiu do alto sobre eles. Para as regras, vale como um golpe por cima. */
  strikeFromAbove(from: Vec3, isHit: EnemyHitTest): void {
    for (const crawler of this.crawlers) {
      if (crawler.isAway || !isHit(crawler.position, crawler.id)) continue;
      this.hitCrawler(crawler, 'stomp', from);
    }
  }

  /** O chefe chamou: os que esperavam por ele saem do chão. */
  summon(): void {
    this.hasSummoned = true;
  }

  /** O instante parado e o tremor de um golpe que acertou. */
  impact(): void {
    this.freezeLeft = IMPACT.freezeSeconds;
    this.options.player.camera.shake(IMPACT.hitShake);
  }

  private hasCome({ appearsAt }: CrawlerActor): boolean {
    return appearsAt === 'summoned' ? this.hasSummoned : this.seconds >= (appearsAt ?? 0);
  }

  private updateCrawlers(deltaSeconds: number, target: Vec3 | null): void {
    this.seconds += deltaSeconds;
    for (const crawler of this.crawlers) {
      if (!crawler.hasEmerged) {
        if (!this.hasCome(crawler)) continue;
        if (crawler.emerge(deltaSeconds)) {
          const { events } = this.options;
          events.publish({ type: 'WorldCue', cue: 'crawler_emerge', position: crawler.position });
        }
        continue;
      }
      const before = crawler.state;
      crawler.update(deltaSeconds, target);
      if (before === crawler.state || crawler.state !== 'windup') continue;
      this.landed.delete(crawler.id);
      this.cue('crawler_warning', crawler.position);
    }
  }

  /** Cada um cede metade da sobreposição, para não virarem um só. */
  private keepApart(): void {
    const { crawlers } = this;
    for (let i = 0; i < crawlers.length; i++) {
      for (let j = i + 1; j < crawlers.length; j++) {
        const [a, b] = [crawlers[i], crawlers[j]];
        if (!a || !b || a.isAway || b.isAway) continue;
        const [dx, dz] = [b.position.x - a.position.x, b.position.z - a.position.z];
        const distance = Math.hypot(dx, dz);
        if (distance >= CRAWLER.spacing) continue;
        // Exatamente no mesmo lugar, qualquer direção serve.
        const [nx, nz] = distance > 0 ? [dx / distance, dz / distance] : [1, 0];
        const half = Math.min((CRAWLER.spacing - distance) / 2, MAX_NUDGE);
        a.nudge(-nx * half, -nz * half);
        b.nudge(nx * half, nz * half);
      }
    }
  }

  private resolveStomps(feet: Vec3): void {
    const { player } = this.options;
    const { velocity } = player.motor.state;
    const crawler = this.crawlers.find(
      (enemy) => !enemy.isAway && isStomp(enemy.position, this.feetBefore, feet, velocity.y),
    );
    if (!crawler) return;
    player.bounce();
    this.hitCrawler(crawler, 'stomp', feet);
  }

  private resolveAxe(feet: Vec3): void {
    const { attack, motor } = this.options.player;
    if (attack && attack.entry !== this.swing) {
      this.swing = attack.entry;
      this.cue('swing', feet);
    }
    if (!attack || attack.seconds < AXE.activeFrom || attack.seconds > AXE.activeTo) return;

    const area = axeArea(feet, motor.state.facing);
    for (const crawler of this.crawlers) {
      if (crawler.isAway || !touches(area, crawlerBody(crawler.position))) continue;
      if (this.axe.hits(attack.entry, crawler.id)) this.hitCrawler(crawler, 'axe', feet);
    }
    for (const barrel of this.barrels) {
      if (barrel.secondsBroken !== null || !touches(area, barrel.body)) continue;
      barrel.smash(this.options.random);
      this.options.physics.removeSolid(barrel.element.id);
      this.cue('barrel_broken', barrel.body.center);
      this.impact();
    }
  }

  private hitCrawler(crawler: CrawlerActor, source: CrawlerHitSource, from: Vec3): void {
    const { events, onEnemyDefeated } = this.options;
    const { center } = crawlerBody(crawler.position);
    for (const event of crawler.hit(source, from)) events.publish(event);
    this.cue('enemy_hit', center);
    this.impact();
    if (!crawler.isDefeated) return;
    this.cue('enemy_defeated', center);
    onEnemyDefeated(crawler.id);
  }

  private resolveLunges(feet: Vec3): void {
    for (const crawler of this.crawlers) {
      if (!crawler.isStriking || this.landed.has(crawler.id)) continue;
      if (!touchesPlayer(lungeArea(crawler.position, crawler.facing), feet)) continue;
      this.landed.add(crawler.id);
      this.options.hurtPlayer(crawler.position);
    }
  }

  /** Encostar não fere, porque não há aviso: só não dá para atravessar o corpo. */
  private pushPlayerOut(feet: Vec3): void {
    const reach = CRAWLER.bodyRadius + PLAYER_BODY.radius;
    for (const { isAway, position } of this.crawlers) {
      if (isAway || feet.y > position.y + CRAWLER.topHeight) continue;
      if (feet.y + PLAYER_BODY.height < position.y) continue;
      const push = pushOut(feet, position, reach);
      if (!push) continue;
      const step = Math.min(push.overlap, MAX_PLAYER_PUSH);
      this.options.player.motor.shove(push.x * step, push.z * step);
    }
  }

  private updateProjectiles(deltaSeconds: number, target: Vec3 | null): void {
    for (const launcher of this.launchers) {
      const action = launcher.update(deltaSeconds);
      if (action === 'warn') this.cue('launcher_warning', launcher.muzzle);
      if (action === 'fire') this.projectiles.launch(launcher.muzzle, launcher.facing);
    }
    const hitsPlayer = ({ position }: Projectile): boolean => {
      const area = { center: position, radius: PROJECTILE.radius };
      if (!target || !touchesPlayer(area, target)) return false;
      this.options.hurtPlayer(position);
      return true;
    };
    this.projectiles.update(deltaSeconds, this.options.physics, hitsPlayer, ({ position }) => {
      this.cue('projectile_burst', { ...position });
    });
  }

  private updateBarrels(deltaSeconds: number, target: Vec3 | null): void {
    for (const barrel of this.barrels) {
      barrel.update(deltaSeconds);
      if (!target || !barrel.hasHeart) continue;
      const { x, y, z } = barrel.element.position;
      const near = Math.hypot(target.x - x, target.y - y, target.z - z) <= BARREL.heartReach;
      if (near && this.options.healPlayer()) barrel.takeHeart();
    }
  }

  private cue(cue: CombatCue, position: Vec3): void {
    this.options.events.publish({ type: 'CombatCue', cue, position });
  }
}

/** Por passo: separa em alguns quadros, sem dar um salto. */
const MAX_NUDGE = 0.04;
/** Mais que os 0,12 m que o jogador anda por passo ao disparar. */
const MAX_PLAYER_PUSH = 0.2;
