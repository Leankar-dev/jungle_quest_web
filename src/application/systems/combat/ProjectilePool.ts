import { type PhysicsPort } from '@application/ports/PhysicsPort';
import { type Vec3 } from '@domain/shared/Vec3';
import { PROJECTILE } from './combatConfig';

/** Mutável de propósito: um objeto novo por passo viraria lixo de memória. */
export interface Projectile {
  active: boolean;
  readonly position: { x: number; y: number; z: number };
  readonly previous: { x: number; y: number; z: number };
  readonly velocity: { x: number; z: number };
  secondsLeft: number;
}

/** Todos os projéteis nascem com a fase e são reutilizados. A lista nunca cresce. */
export class ProjectilePool {
  readonly items: readonly Projectile[];
  private next = 0;

  constructor(size: number = PROJECTILE.poolSize) {
    this.items = Array.from({ length: size }, () => ({
      active: false,
      position: { x: 0, y: 0, z: 0 },
      previous: { x: 0, y: 0, z: 0 },
      velocity: { x: 0, z: 0 },
      secondsLeft: 0,
    }));
  }

  /** Lotado, reaproveita o mais antigo: a vez anda em círculo. */
  launch(from: Vec3, facing: number): void {
    const projectile = this.items[this.next];
    if (!projectile) return;
    this.next = (this.next + 1) % this.items.length;
    projectile.active = true;
    projectile.secondsLeft = PROJECTILE.lifeSeconds;
    Object.assign(projectile.position, { x: from.x, y: from.y, z: from.z });
    Object.assign(projectile.previous, projectile.position);
    projectile.velocity.x = Math.sin(facing) * PROJECTILE.speed;
    projectile.velocity.z = Math.cos(facing) * PROJECTILE.speed;
  }

  /** `hitsPlayer` devolve verdadeiro se acertou; `onBurst` avisa que o projétil se desfez. */
  update(
    deltaSeconds: number,
    physics: PhysicsPort,
    hitsPlayer: (projectile: Projectile) => boolean,
    onBurst: (projectile: Projectile) => void,
  ): void {
    for (const projectile of this.items) {
      if (!projectile.active) continue;
      const { position, previous, velocity } = projectile;
      previous.x = position.x;
      previous.y = position.y;
      previous.z = position.z;
      position.x += velocity.x * deltaSeconds;
      position.z += velocity.z * deltaSeconds;
      projectile.secondsLeft -= deltaSeconds;
      const blocked = physics.castSphere(previous, position, PROJECTILE.radius) < 1;
      if (!hitsPlayer(projectile) && !blocked && projectile.secondsLeft > 0) continue;
      projectile.active = false;
      onBurst(projectile);
    }
  }

  hold(): void {
    for (const { previous, position } of this.items) Object.assign(previous, position);
  }
}
