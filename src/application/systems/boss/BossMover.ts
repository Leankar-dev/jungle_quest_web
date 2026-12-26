import { type BossArena } from '@application/levels/LevelLayout';
import { type PhysicsPort } from '@application/ports/PhysicsPort';
import { vec3, type Vec3 } from '@domain/shared/Vec3';
import { toRadians } from '../combat/combatConfig';
import { type HitSphere, pushOut } from '../combat/hitAreas';
import { headingTo } from '../combat/perception';
import { between } from '../player/CameraRig';
import { lerp, lerpAngle, smoothingFactor } from '../player/smoothing';
import { type BossBrain, type BossPhase } from './BossBrain';
import { type AttackKind, BOSS, PILLAR, STONE } from './bossConfig';
import { Pillar } from './Pillar';

/** O que a tela precisa para desenhar o chefe em um instante. */
export interface BossFrame {
  readonly position: Vec3;
  readonly facing: number;
  readonly speed: number;
  readonly phase: BossPhase;
  readonly secondsInPhase: number;
  readonly attack: AttackKind | null;
  /** 0: ainda sob o chão; 1: todo para fora. */
  readonly risen: number;
}

const PILLAR_REACH = PILLAR.radius + BOSS.bodyRadius;
/** Altura da esfera em que o machado encontra o corpo. */
const BODY_HEIGHT = 0.9;

/**
 * Posição e giro do chefe. A arena é um círculo plano com pilares: contas simples bastam, e o
 * corpo grande nunca enrosca em um canto da física.
 */
export class BossMover {
  readonly pillars: readonly Pillar[];
  isRising = true;
  private place: Vec3;
  private heading: number;
  private risen = 0;
  private before: Vec3;
  private previous: BossFrame;
  private current: BossFrame;

  constructor(
    private readonly arena: BossArena,
    physics: Pick<PhysicsPort, 'setPlatformSolid'>,
  ) {
    this.pillars = arena.pillars.map((element) => new Pillar(element));
    for (const { element } of this.pillars) physics.setPlatformSolid(element.id, true);
    this.place = this.before = arena.position;
    this.heading = toRadians(arena.turnDegrees);
    this.previous = this.current = {
      position: this.place,
      facing: this.heading,
      speed: 0,
      phase: 'arriving',
      secondsInPhase: 0,
      attack: null,
      risen: 0,
    };
  }

  get position(): Vec3 {
    return this.place;
  }

  get facing(): number {
    return this.heading;
  }

  /** O que o machado encontra. */
  get body(): HitSphere {
    const { x, y, z } = this.place;
    return { center: vec3(x, y + BODY_HEIGHT, z), radius: BOSS.bodyRadius };
  }

  get chest(): Vec3 {
    const { x, y, z } = this.place;
    return vec3(x, y + STONE.chestHeight, z);
  }

  /** A mão que solta a pedra, já girada com o corpo. */
  get hand(): Vec3 {
    const { side, up, ahead } = STONE.hand;
    const [sin, cos] = [Math.sin(this.heading), Math.cos(this.heading)];
    const { x, y, z } = this.place;
    return vec3(x + side * cos + ahead * sin, y + up, z - side * sin + ahead * cos);
  }

  ahead(distance: number): Vec3 {
    const { x, y, z } = this.place;
    return vec3(x + Math.sin(this.heading) * distance, y, z + Math.cos(this.heading) * distance);
  }

  begin(): void {
    this.previous = this.current;
    this.before = this.place;
  }

  end({ phase, secondsInPhase, attack }: BossBrain, deltaSeconds: number): void {
    const { x, z } = this.place;
    this.current = {
      position: this.place,
      facing: this.heading,
      speed: Math.hypot(x - this.before.x, z - this.before.z) / deltaSeconds,
      phase,
      secondsInPhase,
      attack,
      risen: this.risen,
    };
  }

  frameAt(alpha: number): BossFrame {
    const { previous, current } = this;
    return {
      ...current,
      position: between(previous.position, current.position, alpha),
      facing: lerpAngle(previous.facing, current.facing, alpha),
      risen: lerp(previous.risen, current.risen, alpha),
    };
  }

  /** Devolve verdadeiro no passo em que acaba de sair do chão. */
  rise(seconds: number): boolean {
    const wasOut = this.risen >= 1;
    this.risen = Math.min(1, seconds / BOSS.riseSeconds);
    return !wasOut && this.risen >= 1;
  }

  finishRising(): void {
    this.risen = 1;
    this.isRising = false;
  }

  turnTo(target: Vec3, rate: number, deltaSeconds: number): void {
    this.heading = lerpAngle(
      this.heading,
      headingTo(this.place, target),
      smoothingFactor(rate, deltaSeconds),
    );
  }

  approach(target: Vec3, keepDistance: number, speed: number, deltaSeconds: number): void {
    this.turnTo(target, BOSS.turnRate, deltaSeconds);
    const { x, y, z } = this.place;
    const [dx, dz] = [target.x - x, target.z - z];
    const distance = Math.hypot(dx, dz);
    if (distance <= keepDistance) return;
    const step = Math.min(speed * deltaSeconds, distance - keepDistance) / distance;
    this.place = vec3(x + dx * step, y, z + dz * step);
    this.goAround(dx, dz, speed * deltaSeconds);
    this.stayInside();
  }

  /** Avança em linha reta. Devolve em que bateu, se bateu. */
  charge(step: number): Pillar | 'edge' | null {
    this.place = this.ahead(step);
    const pillar = this.pillars.find(
      (candidate) => candidate.isStanding && candidate.distanceTo(this.place) < PILLAR_REACH,
    );
    if (pillar) return pillar;
    return this.stayInside() ? 'edge' : null;
  }

  isClear(pillar: Pillar, player: Vec3 | null): boolean {
    return (
      pillar.distanceTo(this.place) > PILLAR.clearance &&
      (player === null || pillar.distanceTo(player) > PILLAR.clearance)
    );
  }

  /** Andando, contorna o pilar pelo lado mais curto em vez de empurrá-lo. */
  private goAround(dx: number, dz: number, step: number): void {
    for (const pillar of this.pillars) {
      if (!pillar.isStanding) continue;
      const push = pushOut(this.place, pillar.element.position, PILLAR_REACH);
      if (!push) continue;
      const side = -push.z * dx + push.x * dz >= 0 ? 1 : -1;
      const { x, y, z } = this.place;
      this.place = vec3(
        x + push.x * push.overlap - push.z * side * step,
        y,
        z + push.z * push.overlap + push.x * side * step,
      );
    }
  }

  /** Devolve se a borda da arena o segurou. */
  private stayInside(): boolean {
    const { position, radius } = this.arena;
    const [dx, dz] = [this.place.x - position.x, this.place.z - position.z];
    const distance = Math.hypot(dx, dz);
    if (distance <= radius) return false;
    const scale = radius / distance;
    this.place = vec3(position.x + dx * scale, position.y, position.z + dz * scale);
    return true;
  }
}
