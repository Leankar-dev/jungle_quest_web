import { type GameEventBus, type WorldCue } from '@application/events/GameEvent';
import { type LevelLayout } from '@application/levels/LevelLayout';
import { type PhysicsPort } from '@application/ports/PhysicsPort';
import { type EntityId } from '@domain/shared/ids';
import { type Vec3 } from '@domain/shared/Vec3';
import { PLAYER_BODY, toRadians } from '../combat/combatConfig';
import { groundHeight } from '../combat/perception';
import { type PlayerController } from '../player/PlayerController';
import { CollapsingPlatform } from './CollapsingPlatform';
import { GroundMap } from './GroundMap';
import { Icicle, ICICLE } from './Icicle';
import { LavaTide } from './LavaTide';
import { type SurfaceProfile } from './surfaceProfiles';
import { type Gust, gustAt, WIND } from './wind';

export interface WorldMechanicsOptions {
  readonly layout: LevelLayout;
  readonly physics: PhysicsPort;
  readonly events: GameEventBus;
  readonly player: PlayerController;
  readonly hurtPlayer: (from: Vec3) => void;
  /** Fere os rastejantes que `isHit` apontar. */
  readonly hurtEnemies: (from: Vec3, isHit: (position: Vec3, id: EntityId) => boolean) => void;
}

const STILL_AIR: Gust = { phase: 'calm', strength: 0 };
const ENEMY_BODY = { height: 0.75, radius: 0.5 } as const;
/** Até onde a sonda procura o chão embaixo de uma estalactite. */
const CEILING_REACH = 30;

/**
 * O que o cenário faz com quem passa por ele. Cada peça é independente e só existe se a fase a
 * declarar: juntar gelo e vento é escrever as duas no JSON, sem uma classe nova.
 */
export class WorldMechanics {
  readonly collapsing: readonly CollapsingPlatform[];
  readonly icicles: readonly Icicle[];
  private readonly ground: GroundMap;
  private readonly tide: LavaTide | null;
  /** Quem a queda atual de cada estalactite já feriu. */
  private readonly struck = new Map<Icicle, Set<EntityId | 'player'>>();
  private readonly windX: number;
  private readonly windZ: number;
  private air: Gust = STILL_AIR;
  private seconds = 0;
  private wasOn: SurfaceProfile | null = null;

  constructor(private readonly options: WorldMechanicsOptions) {
    const { layout, physics } = options;
    this.ground = new GroundMap(layout);
    this.tide = layout.lava ? new LavaTide(layout.lava) : null;
    this.collapsing = layout.platforms
      .filter(({ collapses }) => collapses)
      .map((platform) => new CollapsingPlatform(platform));
    this.icicles = layout.hazards.flatMap((hazard) => {
      if (hazard.kind !== 'icicle') return [];
      const { x, y, z } = hazard.position;
      const tip = { x, y: y - ICICLE.length, z };
      const floor = groundHeight(physics, tip, 0, CEILING_REACH) ?? layout.bounds.min.y;
      return [new Icicle(hazard, floor)];
    });
    const heading = toRadians(layout.wind?.turnDegrees ?? 0);
    this.windX = Math.sin(heading);
    this.windZ = Math.cos(heading);
  }

  get gust(): Gust {
    return this.air;
  }

  /** Altura da lava no instante desenhado; nulo se a fase não tem lava. */
  lavaHeightAt(alpha: number): number | null {
    return this.tide?.heightAt(alpha) ?? null;
  }

  /** O que levou o jogador, se algo levou. Vale como uma queda. */
  get takenBy(): 'lava' | 'quicksand' | null {
    const { motor } = this.options.player;
    const { position, grounded } = motor.state;
    if (this.tide && position.y < this.tide.height) return 'lava';
    if (grounded && this.ground.profileAt(position).burns) return 'lava';
    return motor.isSwallowed ? 'quicksand' : null;
  }

  isSafe(position: Vec3): boolean {
    return this.ground.isSafe(position);
  }

  /** Chame antes de mover o jogador. `isActive` falso: caído ou comemorando. */
  update(deltaSeconds: number, isActive: boolean): void {
    this.seconds += deltaSeconds;
    this.tide?.update(deltaSeconds);
    this.readGround();
    this.blow(deltaSeconds, isActive);
    this.updateCollapsing(deltaSeconds, isActive);
    this.updateIcicles(deltaSeconds, isActive);
  }

  /** O jogador voltou a este lugar depois de um erro. */
  forgive(position: Vec3): void {
    this.tide?.retreatFrom(position.y);
    this.wasOn = null;
  }

  private readGround(): void {
    const { motor } = this.options.player;
    const { position, grounded } = motor.state;
    if (!grounded) {
      this.wasOn = null;
      return;
    }
    const profile = this.ground.profileAt(position);
    motor.surface = profile;
    if (profile !== this.wasOn && profile.sound) this.cue(profile.sound, position);
    this.wasOn = profile;
  }

  private blow(deltaSeconds: number, isActive: boolean): void {
    const { wind } = this.options.layout;
    if (!wind) return;
    const before = this.air.phase;
    this.air = gustAt(wind, this.seconds);
    const { motor } = this.options.player;
    const { position, grounded } = motor.state;
    if (this.air.phase === 'warning' && before !== 'warning') this.cue('wind_warning', position);
    if (this.air.phase !== 'gust' || !isActive) return;
    const grip = grounded ? WIND.groundGrip : 1;
    const step = wind.speed * this.air.strength * grip * deltaSeconds;
    motor.shove(this.windX * step, this.windZ * step);
  }

  private updateCollapsing(deltaSeconds: number, isActive: boolean): void {
    const { physics, player } = this.options;
    const { position, grounded } = player.motor.state;
    for (const collapsing of this.collapsing) {
      const isTouched = isActive && grounded && collapsing.holds(position);
      const phase = collapsing.update(deltaSeconds, isTouched);
      if (!phase) continue;
      const { id, position: place } = collapsing.platform;
      if (phase === 'shaking') this.cue('platform_shake', place);
      else physics.setPlatformSolid(id, phase === 'steady');
      if (phase === 'gone') this.cue('platform_fall', place);
    }
  }

  private updateIcicles(deltaSeconds: number, isActive: boolean): void {
    const { player, hurtPlayer, hurtEnemies } = this.options;
    const feet = isActive ? player.motor.state.position : null;
    for (const icicle of this.icicles) {
      const { position } = icicle.hazard;
      const struck = this.struck.get(icicle) ?? new Set();
      this.struck.set(icicle, struck);
      const isFirst = (id: EntityId | 'player'): boolean => !struck.has(id) && !!struck.add(id);

      const phase = icicle.update(deltaSeconds, feet);
      if (phase === 'shaking') {
        struck.clear();
        this.cue('icicle_crack', position);
      }
      if (phase === 'broken') this.cue('icicle_shatter', { ...position, y: icicle.floorY });
      if (icicle.phase !== 'falling') continue;
      const { height, radius } = PLAYER_BODY;
      if (feet && icicle.hits(feet, height, radius) && isFirst('player')) hurtPlayer(position);
      hurtEnemies(
        position,
        (enemy, id) => icicle.hits(enemy, ENEMY_BODY.height, ENEMY_BODY.radius) && isFirst(id),
      );
    }
  }

  private cue(cue: WorldCue, position: Vec3): void {
    this.options.events.publish({ type: 'WorldCue', cue, position });
  }
}
