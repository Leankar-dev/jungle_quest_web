import { type LevelLayout } from '@application/levels/LevelLayout';
import { type WorldId } from '@domain/shared/ids';
import { DECORATION } from '@infrastructure/levels/decorationCatalog';
import { type AssetRequest } from '../assets/AssetLoader';
import { EXPLORER_ASSETS } from '../characters/ExplorerView';
import { PARTICLE_ASSETS } from '../effects/CombatParticles';
import { surfaceRequests } from '../materials/surfaceMaterial';
import { type WorldTheme } from '../themes/WorldTheme';

export const STAR = 'models/common/star.glb';
export const KEY = 'models/common/key.glb';
export const HEART = 'models/common/heart.glb';
export const BARRELS = 'models/common/wooden_barrels_01.glb';
export const NOISE = 'textures/common/noise.webp';
export const kitOf = (world: WorldId): string => `models/${world}/kit.glb`;
export const crawlerOf = (world: WorldId): string => `models/characters/enemy_crawler_${world}.glb`;
export const structureOf = (world: WorldId): string => `textures/${world}/structure`;

/** Só o que esta fase usa: uma planta que não aparece não é baixada. */
export function levelRequests(layout: LevelLayout, theme: WorldTheme): readonly AssetRequest[] {
  const { props, scatter } = layout.decoration;
  const kinds = new Set(layout.collectibles.map(({ kind }) => kind));
  const models = new Set([
    kitOf(layout.world),
    STAR,
    ...(kinds.has('key') ? [KEY] : []),
    ...(kinds.has('heart') || layout.breakables.length > 0 ? [HEART] : []),
    ...(layout.breakables.length > 0 ? [BARRELS] : []),
    ...(layout.enemies.length > 0 ? [crawlerOf(layout.world)] : []),
    ...[...props, ...scatter].flatMap(({ model }) => DECORATION[model]?.path ?? []),
  ]);
  return [
    { path: theme.hdri, type: 'hdri' },
    { path: NOISE, type: 'data' },
    ...surfaceRequests(theme.terrain.ground),
    ...surfaceRequests(theme.terrain.rock),
    ...surfaceRequests(structureOf(layout.world)),
    ...[...models].map((path): AssetRequest => ({ path, type: 'model' })),
    ...EXPLORER_ASSETS,
    ...PARTICLE_ASSETS,
  ];
}
