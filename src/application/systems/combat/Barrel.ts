import { type Breakable } from '@application/levels/LevelLayout';
import { type RandomSource } from '@application/ports/RandomSource';
import { vec3 } from '@domain/shared/Vec3';
import { BARREL } from './combatConfig';
import { type HitSphere } from './hitAreas';

/** Inteiro → destroços por 3 s → nada. Às vezes, deixa um coração. */
export class Barrel {
  private broken: number | null = null;
  private heart = false;

  constructor(readonly element: Breakable) {}

  get body(): HitSphere {
    const { x, y, z } = this.element.position;
    return { center: vec3(x, y + BARREL.height / 2, z), radius: BARREL.radius };
  }

  /** Há quantos segundos quebrou; nulo se está inteiro. */
  get secondsBroken(): number | null {
    return this.broken;
  }

  get hasHeart(): boolean {
    return this.heart;
  }

  smash(random: RandomSource): void {
    if (this.broken !== null) return;
    this.broken = 0;
    this.heart = random.next() < BARREL.heartChance;
  }

  takeHeart(): void {
    this.heart = false;
  }

  update(deltaSeconds: number): void {
    if (this.broken !== null) this.broken += deltaSeconds;
  }
}
