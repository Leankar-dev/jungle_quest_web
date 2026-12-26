import { type LevelLayout } from '@application/levels/LevelLayout';
import { type LevelDefinition } from '@domain/level/LevelDefinition';
import { entityId, worldOf } from '@domain/shared/ids';
import { vec3 } from '@domain/shared/Vec3';

/** Fase mínima: um piso de 20 × 20 m, sem mais nada. */
export function testLayout(
  definition: LevelDefinition,
  change: Partial<LevelLayout> = {},
): LevelLayout {
  return {
    ...definition,
    world: worldOf(definition.id),
    name: definition.id,
    start: { position: vec3(0, 0, 0), turnDegrees: 0 },
    bounds: { min: vec3(-50, -8, -50), max: vec3(50, 20, 50) },
    terrain: {
      valley: -12,
      hills: 5,
      seed: 1,
      grounds: [{ id: entityId('ground'), position: vec3(0, 0, 0), width: 20, depth: 20 }],
      walls: [],
      zones: [],
      ramps: [],
      water: null,
      ponds: [],
    },
    platforms: [],
    decoration: { props: [], scatter: [] },
    collectibles: [],
    enemies: [],
    hazards: [],
    breakables: [],
    checkpoints: [],
    exit: null,
    boss: null,
    wind: null,
    lava: null,
    storm: false,
    ...change,
  };
}
