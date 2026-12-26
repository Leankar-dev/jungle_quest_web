import { type PhysicsPort } from '@application/ports/PhysicsPort';
import { type RandomSource } from '@application/ports/RandomSource';
import { Crawler, type CrawlerEvent, type CrawlerHitSource } from '@domain/combat/Crawler';
import { type EntityId } from '@domain/shared/ids';
import { vec3, type Vec3 } from '@domain/shared/Vec3';
import { between } from '../player/CameraRig';
import { lerp, lerpAngle } from '../player/smoothing';
import { CRAWLER, toRadians } from './combatConfig';
import { CrawlerBrain, type CrawlerState } from './CrawlerBrain';
import { CrawlerMover } from './CrawlerMover';
import { angleBetween, canSee, headingTo } from './perception';

/** O que a tela precisa para desenhar um rastejante em um instante. */
export interface CrawlerFrame {
  readonly position: Vec3;
  readonly facing: number;
  readonly speed: number;
  readonly state: CrawlerState;
  readonly secondsInState: number;
  /** 0: ainda sob o chão; 1: todo para fora. */
  readonly emerged: number;
}

export interface CrawlerSpawn {
  readonly id: EntityId;
  readonly position: Vec3;
  readonly patrolRadius: number;
  readonly appearsAt: number | 'summoned' | null;
}

const ARRIVED = 0.3;
/** Perto assim do último lugar em que viu o jogador, para e procura. */
const CHASE_STOP = 1;
const MIN_REST = 0.6;
const REST_VARIATION = 1.6;
const MAX_ATTACK_HEIGHT = 1;
const EMERGE_SECONDS = 0.6;

/** Um rastejante: a vida é do domínio, a decisão é do cérebro, e aqui a decisão vira movimento. */
export class CrawlerActor {
  private crawler: Crawler;
  private readonly brain = new CrawlerBrain();
  private readonly mover: CrawlerMover;
  private readonly home: Vec3;
  private restSeconds: number;
  private patrolPoint: Vec3;
  private lastSeen: Vec3;
  /** Foi longe demais: volta para casa sem se distrair. */
  private returning = false;
  private emerged: number;
  private pushX = 0;
  private pushZ = 0;
  private previous: CrawlerFrame;
  private current: CrawlerFrame;

  constructor(
    private readonly physics: PhysicsPort,
    private readonly random: RandomSource,
    private readonly spawn: CrawlerSpawn,
  ) {
    this.crawler = Crawler.spawn(spawn.id);
    this.emerged = spawn.appearsAt === null ? 1 : 0;
    this.home = this.patrolPoint = this.lastSeen = spawn.position;
    this.mover = new CrawlerMover(physics, spawn.position, random.next() * Math.PI * 2);
    // Tempo inicial sorteado: juntos, eles não andam como um pelotão.
    this.restSeconds = random.next() * REST_VARIATION;
    this.previous = this.current = this.capture();
  }

  get id(): EntityId {
    return this.spawn.id;
  }

  get isDefeated(): boolean {
    return this.crawler.isDefeated;
  }

  /** Ainda não saiu do chão ou já foi vencido: não ataca nem pode ser atingido. */
  get isAway(): boolean {
    return this.isDefeated || this.emerged < 1;
  }

  get state(): CrawlerState {
    return this.brain.state;
  }

  get position(): Vec3 {
    return this.mover.position;
  }

  get facing(): number {
    return this.mover.facing;
  }

  /** O bote fere só neste intervalo curto. */
  get isStriking(): boolean {
    return this.state === 'lunge' && this.brain.secondsInState >= CRAWLER.strikeSeconds - 1e-9;
  }

  /** Sai do chão. Devolve se foi neste passo que começou. */
  emerge(deltaSeconds: number): boolean {
    const isStart = this.emerged === 0;
    this.previous = this.current;
    this.emerged = Math.min(1, this.emerged + deltaSeconds / EMERGE_SECONDS);
    this.current = this.capture();
    return isStart;
  }

  get hasEmerged(): boolean {
    return this.emerged >= 1;
  }

  get appearsAt(): CrawlerSpawn['appearsAt'] {
    return this.spawn.appearsAt;
  }

  /** `player` nulo: caiu ou já venceu, e não há mais quem perseguir. */
  update(deltaSeconds: number, player: Vec3 | null): void {
    this.previous = this.current;
    const before = this.mover.position;
    this.think(deltaSeconds, player);
    this.act(deltaSeconds, player);
    const { x, z } = this.mover.position;
    this.mover.speed = Math.hypot(x - before.x, z - before.z) / deltaSeconds;
    this.current = this.capture();
  }

  /** Parado no tempo: sem isto, a interpolação repetiria o último deslocamento. */
  hold(): void {
    this.previous = this.current;
  }

  /** `from` é de onde veio o golpe: ele recua para o lado oposto. */
  hit(source: CrawlerHitSource, from: Vec3): readonly CrawlerEvent[] {
    const { crawler, events } = this.crawler.hit(source);
    if (events.length === 0) return events;
    this.crawler = crawler;
    this.lastSeen = from;
    this.returning = false;
    const { x, z } = this.position;
    const distance = Math.hypot(x - from.x, z - from.z);
    this.pushX = distance > 0 ? (x - from.x) / distance : 0;
    this.pushZ = distance > 0 ? (z - from.z) / distance : 0;
    if (crawler.isDefeated) this.brain.die();
    else this.brain.hurt();
    // O clarão precisa aparecer já na pausa do impacto, e não depois dela.
    this.current = this.capture();
    return events;
  }

  /** Afasta de um vizinho. Bordas e paredes continuam valendo. */
  nudge(dx: number, dz: number): void {
    this.mover.move(dx, dz);
    this.current = this.capture();
  }

  frameAt(alpha: number): CrawlerFrame {
    const { previous, current } = this;
    return {
      ...current,
      position: between(previous.position, current.position, alpha),
      facing: lerpAngle(previous.facing, current.facing, alpha),
      emerged: lerp(previous.emerged, current.emerged, alpha),
    };
  }

  private think(deltaSeconds: number, target: Vec3 | null): void {
    const { position, facing } = this;
    const player = this.isDefeated ? null : target;
    // Quem veio em uma onda caça pela fase toda.
    const isHunter = this.spawn.appearsAt !== null;
    const strayed =
      !isHunter && this.distanceHome() > this.spawn.patrolRadius + CRAWLER.chaseMargin;
    if (strayed) this.returning = true;
    if (this.distanceHome() <= this.spawn.patrolRadius) this.returning = false;

    const sees = player !== null && (isHunter || canSee(this.physics, position, facing, player));
    if (sees) this.lastSeen = player;
    this.brain.update(deltaSeconds, {
      seesPlayer: sees,
      inReach: player !== null && this.isInReach(player),
      mustGiveUp: player === null || this.returning,
    });
  }

  private isInReach(player: Vec3): boolean {
    const { position, facing } = this;
    return (
      Math.hypot(player.x - position.x, player.z - position.z) <= CRAWLER.attackDistance &&
      Math.abs(player.y - position.y) <= MAX_ATTACK_HEIGHT &&
      angleBetween(facing, headingTo(position, player)) <= toRadians(CRAWLER.attackAngleDegrees)
    );
  }

  private act(deltaSeconds: number, player: Vec3 | null): void {
    const { mover, brain } = this;
    switch (brain.state) {
      case 'patrol':
        this.patrol(deltaSeconds);
        break;
      case 'notice':
        this.face(this.lastSeen, CRAWLER.turnRate, deltaSeconds);
        break;
      case 'chase': {
        this.face(this.lastSeen, CRAWLER.turnRate, deltaSeconds);
        const { x, z } = this.lastSeen;
        const far = Math.hypot(x - this.position.x, z - this.position.z) > CHASE_STOP;
        if (far) this.walkTo(this.lastSeen, CRAWLER.chaseSpeed * deltaSeconds);
        break;
      }
      case 'windup':
        this.face(player ?? this.lastSeen, CRAWLER.windupTurnRate, deltaSeconds);
        break;
      case 'lunge': {
        if (brain.secondsInState > CRAWLER.strikeSeconds) break;
        const step = CRAWLER.lungeSpeed * deltaSeconds;
        mover.move(Math.sin(this.facing) * step, Math.cos(this.facing) * step);
        break;
      }
      case 'hurt': {
        // Começa rápido e para: é o tranco do golpe.
        const left = Math.max(0, 1 - brain.secondsInState / CRAWLER.staggerSeconds);
        const step = CRAWLER.staggerSpeed * left ** 2 * deltaSeconds;
        mover.move(this.pushX * step, this.pushZ * step);
        break;
      }
      case 'recover':
      case 'dead':
        break;
    }
  }

  private patrol(deltaSeconds: number): void {
    this.restSeconds -= deltaSeconds;
    if (this.restSeconds > 0) return;
    const { x, z } = this.position;
    const arrived = Math.hypot(this.patrolPoint.x - x, this.patrolPoint.z - z) < ARRIVED;
    if (!arrived) {
      this.face(this.patrolPoint, CRAWLER.turnRate / 2, deltaSeconds);
      if (this.walkTo(this.patrolPoint, CRAWLER.patrolSpeed * deltaSeconds)) return;
    }
    // Chegou, ou encontrou uma borda ou parede: descansa e escolhe outro ponto.
    this.restSeconds = MIN_REST + this.random.next() * REST_VARIATION;
    const angle = this.random.next() * Math.PI * 2;
    // A raiz espalha por igual; sem ela, os pontos se amontoariam no centro.
    const distance = Math.sqrt(this.random.next()) * this.spawn.patrolRadius;
    this.patrolPoint = vec3(
      this.home.x + Math.sin(angle) * distance,
      this.home.y,
      this.home.z + Math.cos(angle) * distance,
    );
  }

  private face(target: Vec3, rate: number, deltaSeconds: number): void {
    this.mover.turnTo(headingTo(this.position, target), rate, deltaSeconds);
  }

  private walkTo(target: Vec3, step: number): boolean {
    const [dx, dz] = [target.x - this.position.x, target.z - this.position.z];
    const distance = Math.hypot(dx, dz);
    if (distance === 0) return false;
    const fraction = Math.min(1, step / distance);
    return this.mover.move(dx * fraction, dz * fraction);
  }

  private distanceHome(): number {
    const { x, z } = this.position;
    return Math.hypot(x - this.home.x, z - this.home.z);
  }

  private capture(): CrawlerFrame {
    const { position, facing, speed } = this.mover;
    const { state, secondsInState } = this.brain;
    return { position, facing, speed, state, secondsInState, emerged: this.emerged };
  }
}
