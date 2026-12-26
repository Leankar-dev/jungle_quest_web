import { type EntityId } from '@domain/shared/ids';
import { type Vec3 } from '@domain/shared/Vec3';

export interface CharacterMovement {
  readonly position: Vec3;
  readonly grounded: boolean;
}

export interface PhysicsPort {
  step(deltaSeconds: number): void;
  /** Tenta deslocar; a posição devolvida já considera paredes, degraus e chão. */
  moveCharacter(id: EntityId, displacement: Vec3): CharacterMovement;
  /** Coloca direto na posição, sem colidir no caminho. Usado ao renascer. */
  placeCharacter(id: EntityId, position: Vec3): void;
}
