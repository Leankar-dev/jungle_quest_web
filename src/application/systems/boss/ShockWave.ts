import { type Vec3, vec3 } from '@domain/shared/Vec3';
import { SHOCK_WAVE } from './bossConfig';

/** O anel que corre pelo chão depois da pancada. Só fere quem estiver com os pés baixos. */
export class ShockWave {
  private origin: Vec3 = vec3(0, 0, 0);
  private reach: number | null = null;
  private previousReach = 0;
  private hasHit = false;

  get center(): Vec3 {
    return this.origin;
  }

  /** Raio do anel no instante desenhado; nulo se não há onda. */
  radiusAt(alpha: number): number | null {
    if (this.reach === null) return null;
    return this.previousReach + (this.reach - this.previousReach) * alpha;
  }

  start(center: Vec3): void {
    this.origin = center;
    this.reach = this.previousReach = 0;
    this.hasHit = false;
  }

  update(deltaSeconds: number): void {
    if (this.reach === null) return;
    this.previousReach = this.reach;
    this.reach += SHOCK_WAVE.speed * deltaSeconds;
    if (this.reach > SHOCK_WAVE.maxRadius) this.reach = null;
  }

  /** Verdadeiro uma vez por onda: dois passos seguidos dentro do anel são um golpe só. */
  strikes({ x, y, z }: Vec3): boolean {
    if (this.reach === null || this.hasHit) return false;
    const { height, halfThickness } = SHOCK_WAVE;
    if (y > this.origin.y + height) return false;
    const distance = Math.hypot(x - this.origin.x, z - this.origin.z);
    if (Math.abs(distance - this.reach) > halfThickness) return false;
    this.hasHit = true;
    return true;
  }
}
