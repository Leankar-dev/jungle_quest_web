import { err, ok, type Result } from './Result';

/** Na ordem em que os mundos são atravessados. */
export const WORLD_IDS = ['forest', 'desert', 'ice', 'volcano'] as const;
export type WorldId = (typeof WORLD_IDS)[number];

export const LEVEL_SLOTS = ['1', '2', '3', 'special', 'boss'] as const;
export type LevelSlot = (typeof LEVEL_SLOTS)[number];

export type LevelId = `${WorldId}-${LevelSlot}`;

export const levelIdOf = (world: WorldId, slot: LevelSlot): LevelId => `${world}-${slot}`;

export const LEVEL_IDS: readonly LevelId[] = WORLD_IDS.flatMap((world) =>
  LEVEL_SLOTS.map((slot) => levelIdOf(world, slot)),
);

export function parseLevelId(text: string): Result<LevelId, 'unknown_level'> {
  const id = LEVEL_IDS.find((candidate) => candidate === text);
  return id ? ok(id) : err('unknown_level');
}

export function splitLevelId(id: LevelId): { world: WorldId; slot: LevelSlot } {
  // Seguro: o tipo LevelId garante exatamente "mundo-posição".
  const [world, slot] = id.split('-') as [WorldId, LevelSlot];
  return { world, slot };
}

export const worldOf = (id: LevelId): WorldId => splitLevelId(id).world;

declare const entityBrand: unique symbol;
/** Texto com "etiqueta": impede passar um texto qualquer onde se espera uma entidade. */
export type EntityId = string & { readonly [entityBrand]: true };

export function entityId(text: string): EntityId {
  if (text === '') throw new RangeError('EntityId não pode ser vazio');
  return text as EntityId;
}
