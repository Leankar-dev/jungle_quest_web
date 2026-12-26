import { type BufferGeometry, Mesh, PlaneGeometry } from 'three';
import { type GameEventBus } from '@application/events/GameEvent';
import { groundSurface } from '@application/levels/surfaces';
import { DECORATION } from '@infrastructure/levels/decorationCatalog';
import { placeDecoration } from '@infrastructure/levels/placeDecoration';
import { textureOf } from '../assets/threeAssets';
import { Debris } from '../effects/Debris';
import { Fires } from '../effects/Fires';
import { Footprints } from '../effects/Footprints';
import { LightShafts } from '../effects/LightShafts';
import { createSurfaceMaterial, surfaceOf } from '../materials/surfaceMaterial';
import { createWaterMaterial } from '../materials/waterMaterial';
import { createPatchGeometry } from '../scene/createPatch';
import { type BuildContext } from './elementBuilders';
import { FIRE_MODEL, NOISE, WATER } from './levelAssets';

export interface AmbientContext extends BuildContext {
  readonly events: GameEventBus;
}

/** O que dá vida ao cenário e não muda nenhuma regra. */
export const AMBIENT_BUILDERS: Readonly<Record<string, (context: AmbientContext) => void>> = {
  water: buildWater,
  shafts: buildShafts,
  fires: buildFires,
  footprints: buildFootprints,
  debris: buildDebris,
};

/** O lago do vale continua além da área da fase, até os morros o fecharem. */
const LAKE_MARGIN = 30;
const LAKE_WAVE_METERS = 7;
const POND_WAVE_METERS = 2.6;
/** O lago é raso: uma margem larga o apagaria inteiro. */
const LAKE_SHORE_METERS = 0.12;

function buildWater({ stage, bundle, layout, depth }: AmbientContext): void {
  const { water, ponds } = layout.terrain;
  if (water === null && ponds.length === 0) return;
  const time = { value: 0 };
  let speed = 1;
  const add = (geometry: BufferGeometry, waveMeters: number, hasSoftBorder: boolean): void => {
    const material = createWaterMaterial({
      normal: textureOf(bundle, WATER),
      color: stage.theme.water,
      time,
      depth,
      waveMeters,
      // A poça fica quase no chão: medir o fundo a faria sumir.
      shoreMeters: hasSoftBorder ? null : LAKE_SHORE_METERS,
    });
    // A poça traz a borda pronta na cor dos vértices.
    material.vertexColors = hasSoftBorder;
    const mesh = new Mesh(geometry, material);
    mesh.receiveShadow = true;
    stage.scene.add(mesh);
    stage.add({
      dispose: () => {
        mesh.removeFromParent();
        geometry.dispose();
        material.dispose();
      },
    });
  };
  if (water !== null) {
    const { min, max } = layout.bounds;
    const lake = new PlaneGeometry(
      max.x - min.x + LAKE_MARGIN * 2,
      max.z - min.z + LAKE_MARGIN * 2,
    ).rotateX(-Math.PI / 2);
    lake.translate((min.x + max.x) / 2, water, (min.z + max.z) / 2);
    add(lake, LAKE_WAVE_METERS, false);
  }
  for (const { position, width, depth: length } of ponds) {
    const surface = { ...position, width, depth: length };
    add(createPatchGeometry(surface, POND_WAVE_METERS), POND_WAVE_METERS, true);
  }
  stage.add({
    update: (deltaSeconds) => {
      time.value += deltaSeconds * speed;
    },
    applyCalm: (calm) => {
      speed = calm ? 0.4 : 1;
    },
    dispose: () => undefined,
  });
}

function buildShafts({ stage, bundle, layout, depth }: AmbientContext): void {
  const { shafts } = stage.theme;
  if (!shafts) return;
  const floors = [
    ...layout.terrain.grounds.map(groundSurface),
    // Na fase só de plataformas, os raios também precisam de onde cair.
    ...layout.platforms.map(({ position, size }) => ({
      ...position,
      width: size.x,
      depth: size.z,
    })),
  ];
  stage.add(
    new LightShafts(stage.scene, {
      settings: shafts,
      grounds: floors,
      sunDirection: stage.sunDirection,
      noise: textureOf(bundle, NOISE),
      depth,
      seed: layout.terrain.seed,
    }),
  );
}

function buildFires({ stage, bundle, layout, depth }: AmbientContext): void {
  const model = DECORATION[FIRE_MODEL];
  const fires = placeDecoration(layout).filter((placed) => placed.model === model);
  if (fires.length === 0) return;
  stage.add(new Fires(stage.scene, fires, textureOf(bundle, NOISE), depth, stage.focus));
}

function buildFootprints({ stage, layout, events }: AmbientContext): void {
  // Os outros mundos têm chão que não guarda marca.
  if (layout.world !== 'desert' && layout.world !== 'ice') return;
  stage.add(new Footprints(stage.scene, events));
}

function buildDebris({ stage, bundle, layout, events }: AmbientContext): void {
  if (!layout.boss) return;
  const rock = createSurfaceMaterial(surfaceOf(bundle, stage.theme.terrain.rock));
  stage.add(new Debris(stage.scene, rock, events));
}
