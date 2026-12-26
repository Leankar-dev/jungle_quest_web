import { type EntityId } from '@domain/shared/ids';
import { type Vec3 } from '@domain/shared/Vec3';
import { FlatWorldPhysics } from './FlatWorldPhysics';

/** O teste diz no que o jogador está encostando, e pode levá-lo a qualquer lugar. */
export class ScriptedPhysics extends FlatWorldPhysics {
  touching: readonly EntityId[] = [];
  readonly platforms = new Map<EntityId, Vec3>();

  override movePlatform(id?: EntityId, position?: Vec3): void {
    if (id && position) this.platforms.set(id, position);
  }

  override sensorsTouching(): readonly EntityId[] {
    return this.touching;
  }
}
