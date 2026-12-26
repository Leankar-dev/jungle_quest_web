import { type Vec3 } from '@domain/shared/Vec3';

export interface Burst {
  readonly count: number;
  /** m/s, para todos os lados. */
  readonly speed: number;
  readonly lift: number;
  readonly gravity: number;
  readonly seconds: number;
  /** Tamanho no início e no fim, em metros. */
  readonly size: readonly [from: number, to: number];
  readonly color: readonly [r: number, g: number, b: number];
}

/** Listas de tamanho fixo, prontas para a placa de vídeo. Lotado, reutiliza a partícula antiga. */
export class ParticlePool {
  readonly positions: Float32Array;
  /** Cor e opacidade. */
  readonly colors: Float32Array;
  readonly sizes: Float32Array;
  private readonly velocities: Float32Array;
  private readonly ages: Float32Array;
  private readonly bursts: (Burst | null)[];
  private next = 0;

  constructor(
    readonly capacity: number,
    private readonly random: () => number = Math.random,
  ) {
    this.positions = new Float32Array(capacity * 3);
    this.colors = new Float32Array(capacity * 4);
    this.sizes = new Float32Array(capacity);
    this.velocities = new Float32Array(capacity * 3);
    this.ages = new Float32Array(capacity);
    this.bursts = Array.from({ length: capacity }, () => null);
  }

  get activeCount(): number {
    return this.bursts.filter((burst) => burst !== null).length;
  }

  emit(burst: Burst, { x, y, z }: Vec3): void {
    for (let n = 0; n < burst.count; n++) {
      const i = this.next;
      this.next = (this.next + 1) % this.capacity;
      const angle = this.random() * Math.PI * 2;
      const upward = this.random() * 2 - 1;
      const flat = Math.sqrt(1 - upward ** 2);
      const speed = burst.speed * (0.5 + this.random() * 0.5);
      this.velocities.set(
        [
          Math.sin(angle) * flat * speed,
          upward * speed + burst.lift,
          Math.cos(angle) * flat * speed,
        ],
        i * 3,
      );
      this.positions.set([x, y, z], i * 3);
      this.ages[i] = 0;
      this.bursts[i] = burst;
    }
  }

  update(deltaSeconds: number): void {
    const { positions, velocities, colors, sizes, ages } = this;
    for (const [i, burst] of this.bursts.entries()) {
      if (!burst) continue;
      const age = (ages[i] ?? 0) + deltaSeconds;
      ages[i] = age;
      const life = age / burst.seconds;
      if (life >= 1) {
        this.bursts[i] = null;
        sizes[i] = 0;
        continue;
      }
      velocities[i * 3 + 1] = (velocities[i * 3 + 1] ?? 0) - burst.gravity * deltaSeconds;
      for (let axis = i * 3; axis < i * 3 + 3; axis++) {
        positions[axis] = (positions[axis] ?? 0) + (velocities[axis] ?? 0) * deltaSeconds;
      }
      const [from, to] = burst.size;
      sizes[i] = from + (to - from) * life;
      colors.set(burst.color, i * 4);
      colors[i * 4 + 3] = 1 - life;
    }
  }
}
