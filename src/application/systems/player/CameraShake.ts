import { vec3, type Vec3 } from '@domain/shared/Vec3';

/** Leve: 6 cm no pior caso. */
const MAX_OFFSET = 0.06;
const DECAY_PER_SECOND = 2.8;
/** Ritmos que não se repetem juntos parecem sorteados, mas dão sempre o mesmo resultado. */
const RHYTHMS = { x: 61, y: 83, z: 47 } as const;

/** Treme e se acalma sozinha. Golpes seguidos somam, com limite. */
export class CameraShake {
  private energy = 0;
  private seconds = 0;

  add(strength: number): void {
    this.energy = Math.min(1, this.energy + strength);
  }

  stop(): void {
    this.energy = 0;
  }

  /** Quanto deslocar a câmera agora; nulo se está quieta. */
  next(deltaSeconds: number): Vec3 | null {
    if (this.energy === 0) return null;
    this.seconds += deltaSeconds;
    // Ao quadrado, golpes fracos mal se notam e os fortes se destacam.
    const size = MAX_OFFSET * this.energy ** 2;
    this.energy = Math.max(0, this.energy - DECAY_PER_SECOND * deltaSeconds);
    const wave = (rhythm: number) => Math.sin(this.seconds * rhythm) * size;
    return vec3(wave(RHYTHMS.x), wave(RHYTHMS.y), wave(RHYTHMS.z));
  }
}
