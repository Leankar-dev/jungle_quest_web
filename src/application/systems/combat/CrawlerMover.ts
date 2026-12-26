import { type PhysicsPort } from '@application/ports/PhysicsPort';
import { vec3, type Vec3 } from '@domain/shared/Vec3';
import { lerpAngle, smoothingFactor } from '../player/smoothing';
import { groundHeight } from './perception';

const BODY_RADIUS = 0.3;
const BODY_HEIGHT = 0.5;
/** Da ponta das patas ao centro: a borda é percebida antes de o corpo passar dela. */
const FEET_REACH = 0.6;
/** Degrau que sobe ou desce sem estranhar. */
const MAX_STEP = 0.3;
const PROBE_ABOVE = 0.6;

/** Leva o rastejante pelo chão. Ele nunca pisa onde não há chão, então não cai. */
export class CrawlerMover {
  facing: number;
  /** Quanto andou no último passo, em m/s. */
  speed = 0;
  private current: Vec3;

  constructor(
    private readonly physics: PhysicsPort,
    position: Vec3,
    facing: number,
  ) {
    this.current = position;
    this.facing = facing;
  }

  get position(): Vec3 {
    return this.current;
  }

  turnTo(heading: number, rate: number, deltaSeconds: number): void {
    this.facing = lerpAngle(this.facing, heading, smoothingFactor(rate, deltaSeconds));
  }

  /** Anda (dx, dz). Se não der, desliza por um dos eixos. Devolve se saiu do lugar. */
  move(dx: number, dz: number): boolean {
    return this.step(dx, dz) || (dx !== 0 && this.step(dx, 0)) || (dz !== 0 && this.step(0, dz));
  }

  private step(dx: number, dz: number): boolean {
    const length = Math.hypot(dx, dz);
    if (length === 0) return false;
    const { x, y, z } = this.current;
    const reach = (length + FEET_REACH) / length;
    const height = groundHeight(
      this.physics,
      vec3(x + dx * reach, y, z + dz * reach),
      PROBE_ABOVE,
      MAX_STEP + PROBE_ABOVE,
    );
    if (height === null || Math.abs(height - y) > MAX_STEP) return false;

    const wall = (length + BODY_RADIUS) / length;
    const from = vec3(x, y + BODY_HEIGHT, z);
    const to = vec3(x + dx * wall, y + BODY_HEIGHT, z + dz * wall);
    if (this.physics.castSphere(from, to, BODY_RADIUS) < 1) return false;

    const next = vec3(x + dx, y, z + dz);
    const ground = groundHeight(this.physics, next, PROBE_ABOVE, MAX_STEP + PROBE_ABOVE) ?? y;
    this.current = vec3(next.x, Math.abs(ground - y) <= MAX_STEP ? ground : y, next.z);
    return true;
  }
}
