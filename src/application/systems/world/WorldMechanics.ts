import { type GameEventBus, type WorldCue } from '@application/events/GameEvent';
import { type LevelLayout } from '@application/levels/LevelLayout';
import { type PhysicsPort } from '@application/ports/PhysicsPort';
import { type EntityId } from '@domain/shared/ids';
import { type Vec3 } from '@domain/shared/Vec3';
import { PLAYER_BODY, toRadians } from '../combat/combatConfig';
import { type EnemyHitTest } from '../combat/hitAreas';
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
  /** Fere os inimigos que `isHit` apontar. */
  readonly hurtEnemies: (from: Vec3, isHit: EnemyHitTest) => void;
}

const STILL_AIR: Gust = { phase: 'calm', strength: 0 };
const ENEMY_BODY = { height: 0.75, radius: 0.5 } as const;
/** Até onde a sonda procura o chão embaixo de uma estalactite. */
const CEILING_REACH = 30;
/** O golpe extra do chefe se espalha neste tempo: dá para ver e reagir. */
const SPREAD_SECONDS = 2;
const BOSS_TIDE_SPEED = 0.8;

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
  /** De 0 a 1: quanto o gelo e a tempestade do chefe já chegaram. */
  private readonly spreading = { frost: 0, storm: 0 };
  private readonly isSpreading = { frost: false, storm: false };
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

  /** Quanto do chão o gelo do chefe já cobriu, de 0 a 1. */
  get frost(): number {
    return this.spreading.frost;
  }

  /** Quanto a tempestade do chefe já fechou o ar, de 0 a 1. */
  get stormStrength(): number {
    return this.spreading.storm;
  }

  /** Solta as estalactites mais próximas deste ponto. */
  dropIcicles(near: Vec3, count: number): void {
    const distance = ({ hazard: { position } }: Icicle): number =>
      Math.hypot(position.x - near.x, position.z - near.z);
    this.icicles
      .filter(({ phase }) => phase === 'hanging')
      .sort((a, b) => distance(a) - distance(b))
      .slice(0, count)
      .forEach((icicle) => icicle.loosen());
  }

  freezeFloor(from: Vec3): void {
    this.isSpreading.frost = true;
    this.ground.freeze();
    this.cue('floor_freeze', from);
  }

  startStorm(from: Vec3): void {
    this.isSpreading.storm = true;
    this.cue('storm_start', from);
  }

  raiseLava(to: number, from: Vec3): void {
    this.tide?.raise(to, BOSS_TIDE_SPEED);
    this.cue('lava_rise', from);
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
    for (const effect of ['frost', 'storm'] as const) {
      if (!this.isSpreading[effect]) continue;
      this.spreading[effect] = Math.min(1, this.spreading[effect] + deltaSeconds / SPREAD_SECONDS);
    }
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
      motor.downhill = null;
      return;
    }
    const profile = this.ground.profileAt(position);
    motor.surface = profile;
    motor.downhill = this.ground.downhillAt(position);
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
    const { player, hurtPlayer, hurtEnemies, layout } = this.options;
    const feet = isActive ? player.motor.state.position : null;
    for (const icicle of this.icicles) {
      const { position } = icicle.hazard;
      const struck = this.struck.get(icicle) ?? new Set();
      this.struck.set(icicle, struck);
      const isFirst = (id: EntityId | 'player'): boolean => !struck.has(id) && !!struck.add(id);

      // Contra um chefe, quem as solta é a pancada dele, e não quem passa embaixo.
      const phase = icicle.update(deltaSeconds, layout.boss ? null : feet);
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
        (enemy, id, { height: tall, radius: wide } = ENEMY_BODY) =>
          icicle.hits(enemy, tall, wide) && isFirst(id),
      );
    }
  }

  private cue(cue: WorldCue, position: Vec3): void {
    this.options.events.publish({ type: 'WorldCue', cue, position });
  }
}
