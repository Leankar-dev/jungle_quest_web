import { type CombatCue, type GameEventBus } from '@application/events/GameEvent';
import { type BossArena } from '@application/levels/LevelLayout';
import { type PhysicsPort } from '@application/ports/PhysicsPort';
import { type RandomSource } from '@application/ports/RandomSource';
import { type BossEvent } from '@domain/combat/Boss';
import { entityId } from '@domain/shared/ids';
import { vec3, type Vec3 } from '@domain/shared/Vec3';
import { AXE, IMPACT, PLAYER_BODY, toRadians } from '../combat/combatConfig';
import { axeArea, type EnemyHitTest, pushOut, touches, touchesPlayer } from '../combat/hitAreas';
import { angleBetween, groundHeight, headingTo } from '../combat/perception';
import { Strike } from '../combat/Strike';
import { type PlayerController } from '../player/PlayerController';
import { BossBrain, type BossPhase } from './BossBrain';
import {
  type AttackKind,
  BOSS,
  type BossConfig,
  CHARGE,
  type EnrageKind,
  SHOCK_WAVE,
  STONE,
} from './bossConfig';
import { type BossFrame, BossMover } from './BossMover';
import { ShockWave } from './ShockWave';
import { type Stone, StonePool } from './StonePool';
import {
  type FightMoment,
  STUN_STRATEGIES,
  type StunArena,
  type StunStrategy,
} from './stunStrategies';

export const BOSS_ID = entityId('boss');

/** O que a luta pede ao resto da fase. */
export interface BossSurroundings extends StunArena {
  /** O golpe da segunda metade da luta. */
  enrage(kind: EnrageKind): void;
}

export interface BossFightOptions {
  readonly config: BossConfig;
  readonly arena: BossArena;
  readonly physics: PhysicsPort;
  readonly events: GameEventBus;
  readonly random: RandomSource;
  readonly player: PlayerController;
  readonly surroundings: BossSurroundings;
  readonly hurtPlayer: (from: Vec3) => void;
  /** A pausa curta que dá peso ao golpe certo. */
  readonly impact: () => void;
  readonly onDefeated: () => void;
}

/** Acima e abaixo dos pés, onde procurar o chão em que a pedra vai cair. */
const GROUND_SEARCH = { above: 0.5, below: 6 } as const;
const MAX_PLAYER_PUSH = 0.2;

/** A luta contra um chefe: o cérebro decide, e aqui a decisão vira movimento, golpe e dano. */
export class BossFight {
  /** Os golpes que este chefe conhece. */
  readonly attacks: ReadonlySet<AttackKind>;
  readonly brain: BossBrain;
  readonly mover: BossMover;
  readonly wave = new ShockWave();
  readonly stones = new StonePool();
  private readonly strategy: StunStrategy;
  private readonly axe = new Strike();
  private hasStarted = false;
  /** Quanto a investida atual já andou, e se ela já acertou. */
  private charged = 0;
  private chargeLanded = false;
  /** A pancada deste passo, que ainda não disse se prendeu os punhos. */
  private hasSlammed = false;

  constructor(private readonly options: BossFightOptions) {
    const { config, arena, random, physics } = options;
    this.attacks = new Set(config.attacks.map(({ kind }) => kind));
    this.brain = new BossBrain(config, random);
    this.mover = new BossMover(arena, physics);
    this.strategy = STUN_STRATEGIES[config.stun];
  }

  /** Durante a apresentação, o jogador só assiste. */
  get isArriving(): boolean {
    return this.brain.phase === 'arriving';
  }

  get isDefeated(): boolean {
    return this.brain.phase === 'defeated';
  }

  /** O machado devolve as pedras deste chefe? */
  get returnsStones(): boolean {
    return this.strategy.stoneReturns;
  }

  frameAt(alpha: number): BossFrame {
    return this.mover.frameAt(alpha);
  }

  skipArrival(): void {
    this.brain.skipArrival();
  }

  /**
   * Os golpes do jogador. Chame antes de tudo o que pode feri-lo no passo: se os dois caírem
   * juntos, o chefe caiu primeiro, e é vitória.
   */
  strike(): void {
    const { attack, motor } = this.options.player;
    if (!attack || this.isArriving || this.isDefeated) return;
    const { position: feet, facing } = motor.state;
    if (attack.seconds >= STONE.returnFrom && attack.seconds <= STONE.returnTo) {
      this.returnStones(feet, facing);
    }
    if (attack.seconds < AXE.activeFrom || attack.seconds > AXE.activeTo) return;
    const area = axeArea(feet, facing);
    if (!touches(area, this.mover.body) || !this.axe.hits(attack.entry, BOSS_ID)) return;
    const events: readonly BossEvent[] = this.isAtCore(feet)
      ? this.brain.hit()
      : [{ type: 'BossHitBlocked' }];
    this.react(events, area.center);
  }

  /** `target` nulo: caído ou comemorando. */
  update(deltaSeconds: number, target: Vec3 | null): void {
    this.mover.begin();
    this.start();
    const { position } = this.mover;
    const distance = target ? Math.hypot(target.x - position.x, target.z - position.z) : null;
    const entered = this.brain.update(deltaSeconds, distance);
    if (entered) this.enter(entered, target);
    this.act(deltaSeconds, target);
    this.updateWave(deltaSeconds, target);
    this.updateStones(deltaSeconds, target);
    this.updatePillars(deltaSeconds, target);
    if (target) this.keepOut(target);
    this.mover.end(this.brain, deltaSeconds);
  }

  hold(): void {
    this.mover.begin();
    this.stones.hold();
  }

  /** Algo caiu do alto. Só importa se for ele que está embaixo. */
  strikeFromAbove(isHit: EnemyHitTest): void {
    const body = { height: BOSS.height, radius: BOSS.bodyRadius };
    if (!this.isDefeated && isHit(this.mover.position, BOSS_ID, body)) this.happen('icicle_hit');
  }

  private start(): void {
    if (this.hasStarted) return;
    this.hasStarted = true;
    this.options.events.publish({ type: 'BossArrived' });
    this.cue('boss_rise');
  }

  private enter(phase: BossPhase, target: Vec3 | null): void {
    const { events, config, surroundings } = this.options;
    if (phase === 'warning') this.cue(this.brain.attack === 'charge' ? 'boss_roar' : 'boss_windup');
    if (phase === 'attacking') this.release(target);
    if (phase === 'enraging') {
      this.cue('boss_roar');
      surroundings.enrage(config.enrage);
    }
    if (phase === 'walking' && this.mover.isRising) {
      this.mover.finishRising();
      events.publish({ type: 'BossFightStarted' });
    }
  }

  /** O instante em que o golpe acontece, junto com o do clipe. */
  private release(target: Vec3 | null): void {
    const { mover } = this;
    switch (this.brain.attack) {
      case 'slam':
        this.wave.start(mover.ahead(SHOCK_WAVE.fistReach));
        this.cue('boss_slam', this.wave.center);
        this.options.player.camera.shake(IMPACT.hurtShake);
        this.strategy.onSlam?.(this.options.surroundings);
        this.hasSlammed = true;
        break;
      case 'throw':
        this.stones.launch(mover.hand, this.landingOf(target), this.options.config.stoneSeconds);
        this.cue('boss_throw', mover.hand);
        break;
      case 'charge':
        this.charged = 0;
        this.chargeLanded = false;
        this.cue('boss_windup');
        break;
      case null:
        break;
    }
  }

  private act(deltaSeconds: number, target: Vec3 | null): void {
    const { brain, mover } = this;
    const { config } = this.options;
    switch (brain.phase) {
      case 'arriving':
        if (mover.rise(brain.secondsInPhase)) this.cue('boss_roar');
        break;
      case 'walking':
        if (target) mover.approach(target, config.keepDistance, config.walkSpeed, deltaSeconds);
        break;
      case 'warning':
        if (target && !brain.isAimLocked) mover.turnTo(target, BOSS.warningTurnRate, deltaSeconds);
        break;
      case 'attacking':
        if (brain.attack === 'charge') this.charge(deltaSeconds, target);
        break;
      case 'recovering':
      case 'stunned':
      case 'enraging':
      case 'defeated':
        break;
    }
  }

  private charge(deltaSeconds: number, target: Vec3 | null): void {
    const { mover } = this;
    const step = CHARGE.speed * deltaSeconds;
    this.charged += step;
    const obstacle = mover.charge(step);
    if (target && !this.chargeLanded) {
      const area = { center: mover.body.center, radius: CHARGE.hitRadius };
      if (touchesPlayer(area, target)) {
        this.chargeLanded = true;
        this.options.hurtPlayer(mover.position);
      }
    }
    if (obstacle && obstacle !== 'edge') {
      obstacle.smash();
      this.options.physics.setPlatformSolid(obstacle.element.id, false);
      this.cue('pillar_broken', obstacle.element.position);
      this.options.player.camera.shake(IMPACT.hurtShake);
      this.happen('pillar_hit');
    }
    // Se o pilar o derrubou, a investida já não existe, e isto não faz nada.
    if (obstacle || this.charged >= CHARGE.maxDistance) this.brain.endAttack();
  }

  private updateWave(deltaSeconds: number, target: Vec3 | null): void {
    this.wave.update(deltaSeconds);
    const { hasSlammed } = this;
    this.hasSlammed = false;
    const isHit = target !== null && this.wave.strikes(target);
    if (isHit) this.options.hurtPlayer(this.wave.center);
    if (isHit && this.strategy.freedByWave) {
      // De perto, a onda acerta no mesmo passo: ele nem chega a ficar preso.
      this.brain.breakFree();
      return;
    }
    if (hasSlammed) this.happen('slam_landed');
  }

  private updateStones(deltaSeconds: number, target: Vec3 | null): void {
    const arrived = this.stones.update(deltaSeconds, this.mover.chest);
    for (const stone of arrived) {
      if (stone.state === 'returning') this.happen('stone_returned');
      else if (target && isUnder(stone, target)) this.options.hurtPlayer(stone.target);
      this.shatter(stone);
    }
    for (const stone of this.stones.items) {
      if (!target || stone.state !== 'flying') continue;
      if (!touchesPlayer({ center: stone.position, radius: STONE.radius }, target)) continue;
      this.options.hurtPlayer({ ...stone.position });
      this.shatter(stone);
    }
  }

  private shatter(stone: Stone): void {
    stone.state = 'idle';
    this.cue('stone_burst', { ...stone.position });
  }

  /** Na hora certa e de frente para ela, o machado devolve a pedra a quem a atirou. */
  private returnStones(feet: Vec3, facing: number): void {
    if (!this.strategy.stoneReturns) return;
    const chest = vec3(feet.x, feet.y + PLAYER_BODY.height / 2, feet.z);
    for (const stone of this.stones.items) {
      const { position, state } = stone;
      if (state !== 'flying') continue;
      const { x, y, z } = position;
      if (Math.hypot(x - chest.x, y - chest.y, z - chest.z) > STONE.returnReach) continue;
      const angle = angleBetween(facing, headingTo(feet, this.mover.position));
      if (angle > toRadians(STONE.returnHalfAngleDegrees)) continue;
      stone.state = 'returning';
      this.cue('stone_returned', { ...position });
      this.options.impact();
    }
  }

  private updatePillars(deltaSeconds: number, target: Vec3 | null): void {
    const { physics } = this.options;
    for (const pillar of this.mover.pillars) {
      const phase = pillar.update(deltaSeconds, this.mover.isClear(pillar, target));
      if (phase === 'rising') this.cue('pillar_rise', pillar.element.position);
      if (phase === 'standing') physics.setPlatformSolid(pillar.element.id, true);
    }
  }

  /** Encostar não fere, porque não há aviso: só não dá para atravessá-lo. */
  private keepOut(feet: Vec3): void {
    if (this.isDefeated || this.isArriving) return;
    const push = pushOut(feet, this.mover.position, BOSS.bodyRadius + PLAYER_BODY.radius);
    if (!push) return;
    const step = Math.min(push.overlap, MAX_PLAYER_PUSH);
    this.options.player.motor.shove(push.x * step, push.z * step);
  }

  private happen(moment: FightMoment): void {
    if (!this.strategy.stunnedBy(moment)) return;
    const events = this.brain.stun();
    for (const event of events) this.options.events.publish(event);
    if (events.length > 0) this.cue('boss_stunned', this.mover.chest);
  }

  private react(events: readonly BossEvent[], contact: Vec3): void {
    const { player, impact, onDefeated } = this.options;
    for (const event of events) {
      this.options.events.publish(event);
      if (event.type === 'BossHitBlocked') {
        this.cue('boss_blocked', contact);
        player.camera.shake(IMPACT.hitShake / 2);
      }
      if (event.type === 'BossHurt') {
        this.cue('boss_hit', contact);
        impact();
      }
      if (event.type !== 'BossDefeated') continue;
      this.stones.clear();
      this.cue('boss_death', this.mover.chest);
      onDefeated();
    }
  }

  private landingOf(target: Vec3 | null): Vec3 {
    const { position } = this.mover;
    if (!target) return this.mover.ahead(this.options.config.keepDistance);
    const { above, below } = GROUND_SEARCH;
    const y = groundHeight(this.options.physics, target, above, below) ?? position.y;
    return vec3(target.x, y, target.z);
  }

  private isAtCore(feet: Vec3): boolean {
    const { position, facing } = this.mover;
    return angleBetween(facing, headingTo(position, feet)) <= toRadians(BOSS.coreHalfAngleDegrees);
  }

  private cue(cue: CombatCue, position: Vec3 = this.mover.position): void {
    this.options.events.publish({ type: 'CombatCue', cue, position });
  }
}

/** Dentro da marca no chão quando a pedra chega. */
const isUnder = ({ target }: Stone, { x, y, z }: Vec3): boolean =>
  Math.hypot(x - target.x, z - target.z) <= STONE.splashRadius &&
  y - target.y <= STONE.splashHeight;
