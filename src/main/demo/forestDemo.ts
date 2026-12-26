import { Group, Mesh, MeshStandardMaterial, Scene, type Object3D } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { type AssetRequest } from '@infrastructure/rendering/assets/AssetLoader';
import {
  cloneModel,
  modelOf,
  textureOf,
  type ThreeBundle,
} from '@infrastructure/rendering/assets/threeAssets';
import { type SurfaceTextures } from '@infrastructure/rendering/materials/terrainMaterial';
import { scatter } from '@infrastructure/rendering/scene/scatter';
import { Stage, type StageContext } from '@infrastructure/rendering/scene/Stage';
import { Terrain } from '@infrastructure/rendering/scene/Terrain';
import { type PlantOptions, Vegetation } from '@infrastructure/rendering/scene/Vegetation';
import { forestTheme } from '@infrastructure/rendering/themes/forest';
import { SeededRandom } from '@infrastructure/system/SeededRandom';

const MODELS = {
  kit: 'models/forest/kit.glb',
  tree: 'models/forest/island_tree_02.glb',
  pachira: 'models/forest/pachira_aquatica_01.glb',
  fern: 'models/forest/fern_02.glb',
  calathea: 'models/forest/calathea_orbifolia_01.glb',
  shrub: 'models/forest/shrub_03.glb',
  rocks: 'models/forest/rock_moss_set_01.glb',
  stump: 'models/forest/tree_stump_01.glb',
  star: 'models/common/star.glb',
  chest: 'models/common/treasure_chest.glb',
} as const;
const NOISE = 'textures/common/noise.webp';

const surfaceRequests = (path: string): AssetRequest[] => [
  { path: `${path}_color.webp`, type: 'color' },
  { path: `${path}_normal.webp`, type: 'data' },
  { path: `${path}_arm.webp`, type: 'data' },
];

const REQUESTS: readonly AssetRequest[] = [
  { path: forestTheme.hdri, type: 'hdri' },
  { path: NOISE, type: 'data' },
  ...surfaceRequests(forestTheme.terrain.ground),
  ...surfaceRequests(forestTheme.terrain.rock),
  ...Object.values(MODELS).map((path): AssetRequest => ({ path, type: 'model' })),
];

/** Peças fixas: nome no kit, posição (Y é somado ao terreno) e giro em graus. */
const KIT_PIECES = [
  { node: 'portal', x: -4.6, y: 0, z: -5, turn: 22 },
  { node: 'checkpoint', x: -4.3, y: 0, z: 0.6, turn: 28 },
  { node: 'platform', x: 4.7, y: 1.75, z: 0, turn: -14 },
  { node: 'spikes', x: 2.6, y: 0, z: 1.4, turn: -14 },
] as const;
const STARS = [
  { x: 2.9, y: 2.75, z: -1.7 },
  { x: 3.8, y: 2.95, z: -2 },
  { x: 4.7, y: 2.75, z: -2.2 },
] as const;
const KEEP_OUT = [
  ...KIT_PIECES.map(({ x, z }) => ({ x, z, radius: 2.6 })),
  // Corredor da câmera inicial.
  { x: 0, z: 7, radius: 4 },
  { x: 0, z: 2, radius: 2.5 },
];

/** Clareira plana no centro e morros arredondados em volta. */
function heightAt(x: number, z: number): number {
  const distance = Math.hypot(x, z);
  const t = Math.min(1, Math.max(0, (distance - 9) / 26));
  const rise = t * t * (3 - 2 * t);
  const hills =
    Math.sin(x * 0.13 + 1.2) * Math.cos(z * 0.11 - 0.4) * 2.4 +
    Math.sin(x * 0.31 - 0.8) * Math.sin(z * 0.27 + 2) * 0.8;
  const bumps = Math.sin(x * 0.9) * Math.cos(z * 0.8) * 0.05;
  return bumps + rise * (3 + hills);
}

export async function createForestDemo(context: StageContext): Promise<Stage> {
  const { renderer, assets, camera, onProgress } = context;
  const bundle = await assets.loadAll(REQUESTS, onProgress);
  const stage = new Stage(renderer, new Scene(), forestTheme, bundle);

  const { ground, rock, tileMeters } = forestTheme.terrain;
  stage.add(
    new Terrain(stage.scene, {
      size: 130,
      segments: 180,
      heightAt,
      tileMeters,
      ground: surfaceOf(bundle, ground),
      rock: surfaceOf(bundle, rock),
      noise: textureOf(bundle, NOISE),
    }),
  );
  addVegetation(stage, bundle);
  addPieces(stage, bundle);

  camera.position.set(0, 2.2, 7.2);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.7, 0);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 3;
  controls.maxDistance = 16;
  controls.maxPolarAngle = Math.PI * 0.52;
  stage.add({
    update: () => {
      controls.update();
      // A câmera nunca entra no chão.
      camera.position.y = Math.max(
        camera.position.y,
        heightAt(camera.position.x, camera.position.z) + 0.4,
      );
    },
    dispose: () => {
      controls.dispose();
    },
  });
  return stage;
}

function surfaceOf(bundle: ThreeBundle, path: string): SurfaceTextures {
  return {
    color: textureOf(bundle, `${path}_color.webp`),
    normal: textureOf(bundle, `${path}_normal.webp`),
    arm: textureOf(bundle, `${path}_arm.webp`),
  };
}

function addVegetation(stage: Stage, bundle: ThreeBundle): void {
  const random = new SeededRandom(2026);
  const vegetation = new Vegetation(stage.scene);
  const time = { value: 0 };
  const wind = { time, strength: forestTheme.wind };

  type Group = Omit<PlantOptions, 'model' | 'points' | 'heightAt' | 'random' | 'nodes'> & {
    readonly model: string;
    /** Cada variante é uma planta; cada planta pode ter mais de um nó. */
    readonly variants: readonly (readonly string[])[];
    readonly count: number;
    readonly from: number;
    readonly to: number;
  };
  const letters = (prefix: string, list: string) =>
    list.split(',').map((letter) => [prefix + letter]);
  const groups: readonly Group[] = [
    {
      model: MODELS.tree,
      variants: [['island_tree_02_LOD0']],
      count: 12,
      from: 11,
      to: 30,
      scale: [1.7, 2.4],
      wind: { ...wind, strength: 0.012 },
      sink: 0.15,
    },
    {
      model: MODELS.pachira,
      variants: ['b', 'c', 'd'].map((v) => [
        `pachira_aquatica_01_bark_${v}`,
        `pachira_aquatica_01_leaves_${v}`,
      ]),
      count: 16,
      from: 8,
      to: 24,
      scale: [1.8, 2.6],
      wind: { ...wind, strength: 0.03 },
      sink: 0.08,
    },
    {
      model: MODELS.fern,
      variants: letters('fern_02_', 'a,b,c,d'),
      count: 120,
      from: 4,
      to: 26,
      scale: [1, 2],
      wind,
    },
    {
      model: MODELS.calathea,
      variants: letters('calathea_orbifolia_01_', 'a,b,c'),
      count: 22,
      from: 5,
      to: 20,
      scale: [1.5, 2.5],
      wind,
    },
    {
      model: MODELS.shrub,
      variants: letters('shrub_03_', 'a,b,c,d'),
      count: 40,
      from: 4,
      to: 22,
      scale: [1.5, 2.5],
      wind,
      castShadow: false,
    },
    {
      model: MODELS.rocks,
      variants: ['1', '3', '4', '6'].map((v) => [`rock_moss_set_01_rock0${v}`]),
      count: 4,
      from: 8,
      to: 28,
      scale: [0.6, 1.3],
      sink: 0.12,
    },
    {
      model: MODELS.stump,
      variants: [['tree_stump_01']],
      count: 3,
      from: 7,
      to: 16,
      scale: [0.9, 1.3],
      sink: 0.05,
    },
  ];
  for (const { model, variants, count, from, to, ...options } of groups) {
    for (const nodes of variants) {
      vegetation.add({
        ...options,
        nodes,
        model: modelOf(bundle, model).scene,
        points: scatter({
          count,
          area: { innerRadius: from, outerRadius: to },
          random,
          keepOut: KEEP_OUT,
        }),
        heightAt,
        random,
      });
    }
  }
  stage.add({
    update: (deltaSeconds) => {
      time.value += deltaSeconds;
    },
    applyQuality: ({ vegetationDensity }) => {
      vegetation.setDensity(vegetationDensity);
    },
    dispose: () => {
      vegetation.dispose();
    },
  });
}

/** Só clones: geometria e materiais são do AssetLoader, então não há o que liberar aqui. */
function addPieces(stage: Stage, bundle: ThreeBundle): void {
  const pieces = new Group();
  const kit = cloneModel(modelOf(bundle, MODELS.kit));
  for (const { node, x, y, z, turn } of KIT_PIECES) {
    const piece = kit.getObjectByName(node);
    if (!piece) throw new Error(`Peça ${node} não existe no kit`);
    place(piece, x, y, z, turn);
    pieces.add(piece);
  }

  const stars = STARS.map(({ x, y, z }) => {
    const star = cloneModel(modelOf(bundle, MODELS.star));
    place(star, x, y, z, 0);
    pieces.add(star);
    return star;
  });
  const chest = cloneModel(modelOf(bundle, MODELS.chest));
  place(chest, -5.9, 0, 0.6, 40);
  pieces.add(chest);

  pieces.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const { material } = object as Mesh;
    // Portal e runas emitem luz própria; sombra neles pareceria errada.
    const glows = material instanceof MeshStandardMaterial && material.emissive.getHex() !== 0;
    object.castShadow = !glows;
    object.receiveShadow = !glows;
  });
  stage.scene.add(pieces);
  stage.add({
    update: (deltaSeconds) => {
      for (const star of stars) star.rotation.y += deltaSeconds * 1.4;
    },
    dispose: () => {
      pieces.removeFromParent();
    },
  });
}

function place(piece: Object3D, x: number, y: number, z: number, turnDegrees: number): void {
  piece.position.set(x, heightAt(x, z) + y, z);
  piece.rotation.y = (turnDegrees * Math.PI) / 180;
}
