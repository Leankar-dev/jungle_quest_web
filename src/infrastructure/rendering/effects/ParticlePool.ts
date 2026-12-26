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

/**
 * Listas de tamanho fixo com a partida de cada partícula: de onde, para onde e quando saiu. O resto
 * do caminho é conta da placa de vídeo. Lotado, reutiliza a partícula mais antiga.
 */
export class ParticlePool {
  readonly origins: Float32Array;
  readonly velocities: Float32Array;
  readonly colors: Float32Array;
  /** Nascimento, duração e gravidade. */
  readonly lives: Float32Array;
  readonly sizes: Float32Array;
  /** Relógio próprio, em segundos. */
  now = 0;
  /** Fração de cada estouro que sai, conforme a qualidade. */
  density = 1;
  /** Muda a cada estouro: quem desenha sabe que há algo novo para enviar. */
  revision = 0;
  private next = 0;
  private lastDeath = 0;

  constructor(
    readonly capacity: number,
    private readonly random: () => number = Math.random,
  ) {
    this.origins = new Float32Array(capacity * 3);
    this.velocities = new Float32Array(capacity * 3);
    this.colors = new Float32Array(capacity * 3);
    this.lives = new Float32Array(capacity * 3);
    this.sizes = new Float32Array(capacity * 2);
  }

  get isEmpty(): boolean {
    return this.now >= this.lastDeath;
  }

  get activeCount(): number {
    let count = 0;
    for (let i = 0; i < this.capacity; i++) {
      const [birth = 0, seconds = 0] = this.lives.subarray(i * 3, i * 3 + 2);
      if (this.now < birth + seconds) count++;
    }
    return count;
  }

  emit(burst: Burst, { x, y, z }: Vec3): void {
    const { count, speed: topSpeed, lift, gravity, seconds, size, color } = burst;
    for (let n = 0; n < Math.ceil(count * this.density); n++) {
      const i = this.next;
      this.next = (this.next + 1) % this.capacity;
      const angle = this.random() * Math.PI * 2;
      const upward = this.random() * 2 - 1;
      const flat = Math.sqrt(1 - upward ** 2);
      const speed = topSpeed * (0.5 + this.random() * 0.5);
      this.velocities[i * 3] = Math.sin(angle) * flat * speed;
      this.velocities[i * 3 + 1] = upward * speed + lift;
      this.velocities[i * 3 + 2] = Math.cos(angle) * flat * speed;
      this.origins[i * 3] = x;
      this.origins[i * 3 + 1] = y;
      this.origins[i * 3 + 2] = z;
      this.colors.set(color, i * 3);
      this.sizes.set(size, i * 2);
      this.lives[i * 3] = this.now;
      this.lives[i * 3 + 1] = seconds;
      this.lives[i * 3 + 2] = gravity;
    }
    this.lastDeath = Math.max(this.lastDeath, this.now + seconds);
    this.revision++;
  }
}
