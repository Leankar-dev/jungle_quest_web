import { type CharacterMovement, type PhysicsPort } from '@application/ports/PhysicsPort';
import { type EntityId } from '@domain/shared/ids';
import { vec3, type Vec3 } from '@domain/shared/Vec3';

/** Chão infinito em y = 0, que pode sumir (`hasFloor`), e uma parede opcional em X. */
export class FlatWorldPhysics implements PhysicsPort {
  hasFloor = true;
  wallX = Infinity;
  ceilingY = Infinity;
  carried = vec3(0, 0, 0);
  stepped = 0;
  /** O que `castSphere` devolve. */
  reach = 1;
  private feet = vec3(0, 0, 0);

  step(): void {
    this.feet = vec3(this.feet.x, this.feet.y, this.feet.z);
  }

  movePlatform(): void {
    throw new Error('Este mundo não tem plataformas');
  }

  moveCharacter(_id: EntityId, by: Vec3): CharacterMovement {
    const x = this.feet.x + by.x + this.carried.x;
    const y = this.feet.y + by.y;
    this.feet = vec3(
      Math.min(x, this.wallX),
      Math.min(this.hasFloor ? Math.max(0, y) : y, this.ceilingY),
      this.feet.z + by.z,
    );
    return {
      position: this.feet,
      grounded: this.hasFloor && this.feet.y <= 0,
      walls: x > this.wallX ? [vec3(-1, 0, 0)] : [],
      hitCeiling: y > this.ceilingY,
      carried: this.carried,
      stepped: this.stepped,
    };
  }

  readonly hidden = new Set<EntityId>();
  setPlatformSolid(id: EntityId, isSolid: boolean): void {
    if (isSolid) this.hidden.delete(id);
    else this.hidden.add(id);
  }

  placeCharacter(_id: EntityId, position: Vec3): void {
    this.feet = position;
  }

  readonly removed: EntityId[] = [];
  removeSolid(id: EntityId): void {
    this.removed.push(id);
  }

  sensorsTouching(): readonly EntityId[] {
    return [];
  }

  castSphere(): number {
    return this.reach;
  }
}
