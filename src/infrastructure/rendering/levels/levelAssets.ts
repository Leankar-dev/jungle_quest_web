import { type LevelLayout } from '@application/levels/LevelLayout';
import { type WorldId } from '@domain/shared/ids';
import { BOSSES, type EnrageKind } from '@application/systems/boss/bossConfig';
import { DECORATION } from '@infrastructure/levels/decorationCatalog';
import { type AssetRequest } from '../assets/AssetLoader';
import { EXPLORER_ASSETS } from '../characters/ExplorerView';
import { PARTICLE_ASSETS } from '../effects/CombatParticles';
import { surfaceRequests } from '../materials/surfaceMaterial';
import { type WorldTheme } from '../themes/WorldTheme';

export const STAR = 'models/common/star.glb';
export const KEY = 'models/common/key.glb';
export const HEART = 'models/common/heart.glb';
export const CHEST = 'models/common/treasure_chest.glb';
export const BARRELS = 'models/common/wooden_barrels_01.glb';
export const ICE = 'textures/ice/ice';
export const LAVA = {
  color: 'textures/volcano/lava_color.webp',
  emissive: 'textures/volcano/lava_emissive.webp',
} as const;
export const particle = (name: string): string => `textures/particles/${name}.webp`;
export const SOFT = particle('soft');
export const NOISE = 'textures/common/noise.webp';
export const WATER = 'textures/common/water_normal.webp';
export const kitOf = (world: WorldId): string => `models/${world}/kit.glb`;
export const crawlerOf = (world: WorldId): string => `models/characters/enemy_crawler_${world}.glb`;
export const golemOf = (world: WorldId): string => `models/characters/boss_golem_${world}.glb`;
export const structureOf = (world: WorldId): string => `textures/${world}/structure`;

/** O nome da fogueira no catálogo de decoração. */
export const FIRE_MODEL = 'brazier';

/** O chefe desta fase muda a arena assim na metade da vida? */
export const changesArena = ({ boss, world }: LevelLayout, kind: EnrageKind): boolean =>
  boss !== null && BOSSES[world].enrage === kind;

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
    ...(layout.boss ? [golemOf(layout.world)] : []),
    ...(layout.exit?.kind === 'chest' ? [CHEST] : []),
    ...(layout.enemies.length > 0 ? [crawlerOf(layout.world)] : []),
    ...[...props, ...scatter].flatMap(({ model }) => DECORATION[model]?.path ?? []),
  ]);
  const needsIce = layout.terrain.ramps.length > 0 || changesArena(layout, 'ice_floor');
  const storm = changesArena(layout, 'sandstorm') ? theme.storm?.weather : undefined;
  const surfaces = new Set(layout.terrain.zones.map(({ surface }) => surface));
  const particles = new Set([
    ...[...theme.weather, ...(storm ?? [])].map(({ texture }) => particle(texture)),
    ...(layout.hazards.some(({ kind }) => kind === 'icicle') ? [SOFT] : []),
  ]);
  const hasWater = layout.terrain.water !== null || layout.terrain.ponds.length > 0;
  const hasLava = layout.lava !== null || surfaces.has('lava');
  const requests: readonly AssetRequest[] = [
    { path: theme.hdri, type: 'hdri' },
    { path: NOISE, type: 'data' },
    ...surfaceRequests(theme.terrain.ground),
    ...surfaceRequests(theme.terrain.rock),
    ...surfaceRequests(structureOf(layout.world)),
    ...[...models].map((path): AssetRequest => ({ path, type: 'model' })),
    ...EXPLORER_ASSETS,
    ...PARTICLE_ASSETS,
    ...(hasWater ? [{ path: WATER, type: 'data' } as const] : []),
    ...(needsIce || surfaces.has('ice') ? surfaceRequests(ICE) : []),
    ...(hasLava ? Object.values(LAVA).map((path): AssetRequest => ({ path, type: 'color' })) : []),
    ...[...particles].map((path): AssetRequest => ({ path, type: 'color' })),
  ];
  // A fumaça serve ao combate e ao clima: pedida duas vezes, contaria em dobro no progresso.
  return [...new Map(requests.map((request) => [request.path, request])).values()];
}
