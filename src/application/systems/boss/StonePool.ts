import { type Vec3 } from '@domain/shared/Vec3';
import { STONE } from './bossConfig';

interface MutablePoint {
  x: number;
  y: number;
  z: number;
}

/** Mutável de propósito, como os projéteis: nenhum objeto novo durante a luta. */
export interface Stone {
  state: 'idle' | 'flying' | 'returning';
  readonly position: MutablePoint;
  readonly previous: MutablePoint;
  readonly velocity: MutablePoint;
  /** Onde vai cair: a marca no chão. */
  readonly target: MutablePoint;
  secondsLeft: number;
  flightSeconds: number;
}

const point = (): MutablePoint => ({ x: 0, y: 0, z: 0 });

/** As pedras do chefe: arco até a marca ou, rebatidas, de volta em linha reta. */
export class StonePool {
  readonly items: readonly Stone[] = Array.from({ length: STONE.poolSize }, () => ({
    state: 'idle' as const,
    position: point(),
    previous: point(),
    velocity: point(),
    target: point(),
    secondsLeft: 0,
    flightSeconds: 1,
  }));
  private next = 0;

  /** A velocidade inicial sai do alvo e do tempo: a pedra sempre cai exatamente na marca. */
  launch(from: Vec3, target: Vec3, seconds: number): void {
    const stone = this.items[this.next];
    if (!stone) return;
    this.next = (this.next + 1) % this.items.length;
    stone.state = 'flying';
    stone.secondsLeft = stone.flightSeconds = seconds;
    copy(stone.position, from);
    copy(stone.previous, from);
    copy(stone.target, target);
    stone.velocity.x = (target.x - from.x) / seconds;
    stone.velocity.z = (target.z - from.z) / seconds;
    stone.velocity.y = (target.y - from.y) / seconds + (STONE.gravity * seconds) / 2;
  }

  /** Avança e devolve as que chegaram: ao chão ou, rebatidas, a `home`. */
  update(deltaSeconds: number, home: Vec3): readonly Stone[] {
    return this.items.filter((stone) => {
      if (stone.state === 'idle') return false;
      const { position, previous, velocity } = stone;
      copy(previous, position);
      if (stone.state === 'returning') return moveTowards(position, home, deltaSeconds);
      position.x += velocity.x * deltaSeconds;
      position.y += velocity.y * deltaSeconds - (STONE.gravity * deltaSeconds ** 2) / 2;
      position.z += velocity.z * deltaSeconds;
      velocity.y -= STONE.gravity * deltaSeconds;
      stone.secondsLeft -= deltaSeconds;
      return stone.secondsLeft <= 0;
    });
  }

  hold(): void {
    for (const { previous, position } of this.items) copy(previous, position);
  }

  clear(): void {
    for (const stone of this.items) stone.state = 'idle';
  }
}

function copy(to: MutablePoint, { x, y, z }: Vec3): void {
  to.x = x;
  to.y = y;
  to.z = z;
}

/** Devolve se chegou. */
function moveTowards(position: MutablePoint, home: Vec3, deltaSeconds: number): boolean {
  const [dx, dy, dz] = [home.x - position.x, home.y - position.y, home.z - position.z];
  const distance = Math.hypot(dx, dy, dz);
  const step = STONE.returnSpeed * deltaSeconds;
  if (distance <= step) return true;
  position.x += (dx / distance) * step;
  position.y += (dy / distance) * step;
  position.z += (dz / distance) * step;
  return false;
}
