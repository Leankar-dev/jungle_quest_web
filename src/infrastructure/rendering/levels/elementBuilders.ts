import {
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type LevelLayout, type Platform } from '@application/levels/LevelLayout';
import { groundSurface } from '@application/levels/surfaces';
import { LAUNCHER } from '@application/systems/combat/combatConfig';
import { platformPosition } from '@application/systems/player/PlatformPath';
import { type Vec3 } from '@domain/shared/Vec3';
import { type DecorationModel } from '@infrastructure/levels/decorationCatalog';
import { placeDecoration } from '@infrastructure/levels/placeDecoration';
import { valleyHeight } from '@infrastructure/levels/valleyHeight';
import { cloneModel, modelOf, textureOf, type ThreeBundle } from '../assets/threeAssets';
import { CrawlerView } from '../characters/CrawlerView';
import { BarrelParts, BarrelView } from '../effects/BarrelView';
import { createSurfaceMaterial, enableShadows, surfaceOf } from '../materials/surfaceMaterial';
import { createTerrainMaterial } from '../materials/terrainMaterial';
import { bakeMeshes } from '../scene/bakeMeshes';
import { createBoxGeometry } from '../scene/createBox';
import { createCliff } from '../scene/createCliff';
import { type Stage } from '../scene/Stage';
import { Terrain } from '../scene/Terrain';
import { Vegetation } from '../scene/Vegetation';
import { BARRELS, crawlerOf, HEART, KEY, kitOf, NOISE, STAR, structureOf } from './levelAssets';
import { type LevelView } from './LevelView';

export interface BuildContext {
  readonly stage: Stage;
  readonly bundle: ThreeBundle;
  readonly layout: LevelLayout;
  readonly view: LevelView;
  readonly camera: { readonly position: Vector3 };
}

/** Paisagem além da área da fase, em metros. */
const LANDSCAPE_MARGIN = 45;
const METERS_PER_SEGMENT = 1.6;
const STRUCTURE_TILE_METERS = 2;
const SPIN_SPEED = 1.4;
const FLOAT_HEIGHT = 0.08;
/** Maior que o real: a chave é o objetivo e precisa ser vista de longe. */
const KEY_SCALE = 1.4;
const RUNE_OFF_INTENSITY = 0.12;
const UP = new Vector3(0, 1, 0);

/** Um construtor por tipo de elemento, como em `buildColliders`. */
export const ELEMENT_BUILDERS: Readonly<Record<string, (context: BuildContext) => void>> = {
  landscape: buildLandscape,
  walls: buildWalls,
  platforms: buildPlatforms,
  decoration: buildDecoration,
  fragments: buildFragments,
  pickups: buildPickups,
  enemies: buildCrawlers,
  hazards: buildHazards,
  launchers: buildLaunchers,
  barrels: buildBarrels,
  checkpoints: buildCheckpoints,
  exit: buildExit,
};

function buildLandscape({ stage, bundle, layout }: BuildContext): void {
  const { ground, rock, tileMeters } = stage.theme.terrain;
  const { min, max } = layout.bounds;
  const size = Math.max(max.x - min.x, max.z - min.z) + LANDSCAPE_MARGIN * 2;
  const surfaces = {
    ground: surfaceOf(bundle, ground),
    rock: surfaceOf(bundle, rock),
    noise: textureOf(bundle, NOISE),
  };
  stage.add(
    new Terrain(stage.scene, {
      ...surfaces,
      size,
      center: { x: (min.x + max.x) / 2, z: (min.z + max.z) / 2 },
      segments: Math.round(size / METERS_PER_SEGMENT),
      heightAt: valleyHeight(layout),
      tileMeters,
    }),
  );

  const cliffs = layout.terrain.grounds.map((piece) =>
    // Um pouco abaixo do vale, para não sobrar fresta na base.
    createCliff(groundSurface(piece), layout.terrain.valley - 2, tileMeters),
  );
  const geometry = mergeGeometries(cliffs) as ReturnType<typeof mergeGeometries> | null;
  for (const cliff of cliffs) cliff.dispose();
  if (!geometry) throw new Error('Fase sem chão');
  const material = createTerrainMaterial(surfaces.ground, surfaces.rock, surfaces.noise);
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  stage.scene.add(mesh);
  stage.add({
    dispose: () => {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  });
}

function buildWalls({ stage, bundle, layout }: BuildContext): void {
  const boxes = layout.terrain.walls.map(({ position, size }) => ({
    size,
    center: new Vector3(position.x, position.y + size.y / 2, position.z),
  }));
  addStructure(stage, bundle, layout, boxes);
}

function buildPlatforms(context: BuildContext): void {
  const { stage, bundle, layout, view } = context;
  const blocks = layout.platforms.filter(({ model }) => model === 'block');
  addStructure(
    stage,
    bundle,
    layout,
    blocks
      .filter(({ path }) => path === null)
      .map(({ position, size }) => ({
        size,
        center: new Vector3(position.x, position.y - size.y / 2, position.z),
      })),
  );

  const kit = modelOf(bundle, kitOf(layout.world)).scene;
  const pieces = new Group();
  const moving: { platform: Platform; piece: Object3D }[] = [];
  for (const platform of layout.platforms) {
    if (platform.model === 'block') continue;
    const piece = pieceOf(kit, platform.model);
    piece.position.copy(platform.position);
    pieces.add(piece);
    if (platform.path) moving.push({ platform, piece });
  }
  enableShadows(pieces);
  stage.scene.add(pieces);
  stage.add({
    update: (_deltaSeconds, alpha) => {
      const seconds = view.secondsAt(alpha);
      for (const { platform, piece } of moving) {
        if (platform.path) piece.position.copy(platformPosition(platform.path, seconds));
      }
    },
    dispose: () => {
      pieces.removeFromParent();
    },
  });
}

function buildDecoration({ stage, bundle, layout, camera }: BuildContext): void {
  const vegetation = new Vegetation(stage.scene);
  const time = { value: 0 };
  const groups = new Map<
    string,
    { model: DecorationModel; variant: number; matrices: Matrix4[] }
  >();
  for (const { model, variant, x, y, z, turn, scale } of placeDecoration(layout)) {
    const key = `${model.path}#${String(variant)}`;
    const group = groups.get(key) ?? { model, variant, matrices: [] };
    groups.set(key, group);
    group.matrices.push(
      new Matrix4().compose(
        new Vector3(x, y, z),
        new Quaternion().setFromAxisAngle(UP, turn),
        new Vector3().setScalar(scale),
      ),
    );
  }
  for (const { model, variant, matrices } of groups.values()) {
    vegetation.addCopies({
      model: modelOf(bundle, model.path).scene,
      nodes: model.variants[variant] ?? [],
      matrices,
      castShadow: model.castShadow,
      essential: model.collider !== undefined,
      maxDistance: model.maxDistance,
      ...(model.wind === undefined ? {} : { wind: { time, strength: model.wind } }),
    });
  }
  stage.add({
    update: (deltaSeconds) => {
      time.value += deltaSeconds;
      vegetation.hideFar(camera.position);
    },
    applyQuality: ({ vegetationDensity }) => {
      vegetation.setDensity(vegetationDensity);
    },
    dispose: () => {
      vegetation.dispose();
    },
  });
}

/** Vinte estrelas em um só desenho. */
function buildFragments({ stage, bundle, layout, view }: BuildContext): void {
  const fragments = layout.collectibles.filter(({ kind }) => kind === 'fragment');
  const parts = bakeMeshes(modelOf(bundle, STAR).scene, ['Star']);
  const meshes = parts.map(({ geometry, material }) => {
    const mesh = new InstancedMesh(geometry, material, fragments.length);
    mesh.castShadow = true;
    // As cópias giram e somem: a caixa calculada no início deixaria de valer.
    mesh.frustumCulled = false;
    stage.scene.add(mesh);
    return mesh;
  });
  const matrix = new Matrix4();
  const position = new Vector3();
  const rotation = new Quaternion();
  const size = new Vector3();
  let seconds = 0;
  stage.add({
    update: (deltaSeconds) => {
      seconds += deltaSeconds;
      fragments.forEach((fragment, i) => {
        floatAt(position, fragment.position, seconds, i);
        rotation.setFromAxisAngle(UP, seconds * SPIN_SPEED + i * 0.5);
        size.setScalar(view.isTaken(fragment.id) ? 0 : 1);
        matrix.compose(position, rotation, size);
        for (const mesh of meshes) mesh.setMatrixAt(i, matrix);
      });
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    },
    dispose: () => {
      for (const mesh of meshes) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.dispose();
      }
    },
  });
}

function buildPickups({ stage, bundle, layout, view }: BuildContext): void {
  const pickups = layout.collectibles.flatMap(({ id, kind, position }) => {
    if (kind === 'fragment') return [];
    const piece = cloneModel(modelOf(bundle, kind === 'key' ? KEY : HEART));
    if (kind === 'key') piece.scale.setScalar(KEY_SCALE);
    return [{ id, position, piece }];
  });
  addFloating(stage, view, pickups);
}

function buildCrawlers({ stage, bundle, layout, view }: BuildContext): void {
  if (view.combat.crawlers.length === 0) return;
  const model = modelOf(bundle, crawlerOf(layout.world));
  for (const crawler of view.combat.crawlers) {
    stage.add(new CrawlerView(stage.scene, model, (alpha) => crawler.frameAt(alpha)));
  }
}

function buildLaunchers({ stage, bundle, layout, view }: BuildContext): void {
  const { launchers, projectiles } = view.combat;
  if (launchers.length === 0) return;
  const { size } = LAUNCHER;
  addStructure(
    stage,
    bundle,
    layout,
    launchers.map(({ hazard: { position } }) => ({
      size: { x: size, y: size, z: size },
      center: new Vector3(position.x, position.y + size / 2, position.z),
    })),
  );
  const kit = modelOf(bundle, kitOf(layout.world)).scene;
  // A pedra cresce na boca do lançador: é o aviso do tiro.
  const loaded = launchers.map((launcher) => {
    const piece = pieceOf(kit, 'projectile');
    piece.position.copy(launcher.muzzle);
    return { launcher, piece, fullSize: piece.scale.x };
  });
  const flying = projectiles.items.map((projectile) => ({
    projectile,
    piece: pieceOf(kit, 'projectile'),
  }));
  addPieces(
    stage,
    [...loaded, ...flying].map(({ piece }) => piece),
  );
  let seconds = 0;
  stage.add({
    update: (deltaSeconds, alpha) => {
      seconds += deltaSeconds;
      for (const { launcher, piece, fullSize } of loaded) {
        piece.visible = launcher.warning > 0;
        piece.scale.setScalar(fullSize * Math.max(0.01, launcher.warning));
      }
      for (const { projectile, piece } of flying) {
        piece.visible = projectile.active;
        if (!projectile.active) continue;
        piece.position.lerpVectors(projectile.previous, projectile.position, alpha);
        piece.rotation.set(seconds * 7, seconds * 4, 0);
      }
    },
    dispose: () => undefined,
  });
}

function buildBarrels({ stage, bundle, view }: BuildContext): void {
  const { barrels } = view.combat;
  if (barrels.length === 0) return;
  const parts = new BarrelParts(modelOf(bundle, BARRELS).scene);
  const hearts = barrels.map((barrel) => ({
    barrel,
    piece: cloneModel(modelOf(bundle, HEART)),
  }));
  for (const barrel of barrels) stage.add(new BarrelView(stage.scene, parts, barrel));
  addPieces(
    stage,
    hearts.map(({ piece }) => piece),
  );
  let seconds = 0;
  stage.add({
    update: (deltaSeconds) => {
      seconds += deltaSeconds;
      for (const { barrel, piece } of hearts) {
        const { x, y, z } = barrel.element.position;
        piece.visible = barrel.hasHeart;
        floatAt(piece.position, { x, y: y + 0.5, z }, seconds, 0);
        piece.rotation.y = seconds * SPIN_SPEED;
      }
    },
    dispose: () => {
      parts.dispose();
    },
  });
}

function buildHazards({ stage, bundle, layout }: BuildContext): void {
  const kit = modelOf(bundle, kitOf(layout.world)).scene;
  addPieces(
    stage,
    layout.hazards.flatMap(({ kind, position }) => {
      if (kind !== 'spikes') return [];
      const piece = pieceOf(kit, 'spikes');
      piece.position.copy(position);
      return [piece];
    }),
  );
}

function buildCheckpoints({ stage, bundle, layout, view }: BuildContext): void {
  const kit = modelOf(bundle, kitOf(layout.world)).scene;
  const checkpoints = layout.checkpoints.map(({ id, position, turnDegrees }) => {
    const piece = pieceOf(kit, 'checkpoint');
    placeAt(piece, position, turnDegrees);
    return { id, piece, rune: ownMaterial(piece, 'glow') };
  });
  addPieces(
    stage,
    checkpoints.map(({ piece }) => piece),
    checkpoints.map(({ rune }) => rune),
  );
  const fullIntensity = checkpoints[0]?.rune.emissiveIntensity ?? 1;
  stage.add({
    update: () => {
      for (const { id, rune } of checkpoints) {
        const isActive = view.activeCheckpoint === id;
        rune.emissiveIntensity = fullIntensity * (isActive ? 1 : RUNE_OFF_INTENSITY);
      }
    },
    dispose: () => undefined,
  });
}

function buildExit({ stage, bundle, layout, view }: BuildContext): void {
  const { exit } = layout;
  if (!exit) return;
  const portal = pieceOf(modelOf(bundle, kitOf(layout.world)).scene, 'portal');
  placeAt(portal, exit.position, exit.turnDegrees);
  const energy = meshWithMaterial(portal, 'portal');
  const material = (energy.material as Material).clone();
  // Sem névoa, a luz do portal aparece de longe: é o marco que diz para onde ir.
  if ('fog' in material) material.fog = false;
  energy.material = material;
  addPieces(stage, [portal], [material]);
  stage.add({
    update: () => {
      energy.visible = view.isPortalOpen;
    },
    dispose: () => undefined,
  });
}

interface Box {
  readonly size: Vec3;
  readonly center: Vector3;
}

/** Todas as caixas de pedra viram uma malha só. */
function addStructure(
  stage: Stage,
  bundle: ThreeBundle,
  { world }: LevelLayout,
  boxes: readonly Box[],
): void {
  if (boxes.length === 0) return;
  const geometries = boxes.map(({ size, center }) =>
    createBoxGeometry(size, STRUCTURE_TILE_METERS).translate(center.x, center.y, center.z),
  );
  const geometry = mergeGeometries(geometries);
  for (const box of geometries) box.dispose();
  const material = createSurfaceMaterial(surfaceOf(bundle, structureOf(world)));
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  stage.scene.add(mesh);
  stage.add({
    dispose: () => {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  });
}

interface FloatingPiece {
  readonly id: Parameters<LevelView['isTaken']>[0];
  readonly position: Vec3;
  readonly piece: Object3D;
}

/** Gira, flutua e some quando o jogo diz que foi pego. */
function addFloating(stage: Stage, view: LevelView, items: readonly FloatingPiece[]): void {
  addPieces(
    stage,
    items.map(({ piece }) => piece),
  );
  let seconds = 0;
  stage.add({
    update: (deltaSeconds) => {
      seconds += deltaSeconds;
      items.forEach(({ id, position, piece }, i) => {
        piece.visible = !view.isTaken(id);
        floatAt(piece.position, position, seconds, i);
        piece.rotation.y = seconds * SPIN_SPEED;
      });
    },
    dispose: () => undefined,
  });
}

/** Geometria é do AssetLoader; aqui só se liberam os materiais clonados. */
function addPieces(
  stage: Stage,
  pieces: readonly Object3D[],
  ownMaterials: readonly Material[] = [],
): void {
  if (pieces.length === 0) return;
  const group = new Group();
  group.add(...pieces);
  enableShadows(group);
  stage.scene.add(group);
  stage.add({
    dispose: () => {
      group.removeFromParent();
      for (const material of ownMaterials) material.dispose();
    },
  });
}

function floatAt(target: Vector3, { x, y, z }: Vec3, seconds: number, index: number): void {
  target.set(x, y + Math.sin(seconds * 2 + index) * FLOAT_HEIGHT, z);
}

function placeAt(piece: Object3D, position: Vec3, turnDegrees: number): void {
  piece.position.copy(position);
  piece.rotation.y = (turnDegrees * Math.PI) / 180;
}

/** Cópia de uma peça do kit; geometria e materiais continuam compartilhados. */
function pieceOf(kit: Object3D, name: string): Object3D {
  const piece = kit.getObjectByName(name);
  if (!piece) throw new Error(`Peça ${name} não existe no kit`);
  return piece.clone();
}

function meshWithMaterial(piece: Object3D, name: string): Mesh {
  const found: Mesh[] = [];
  piece.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const mesh = object as Mesh;
    if ((mesh.material as Material).name === name) found.push(mesh);
  });
  const [mesh] = found;
  if (!mesh) throw new Error(`Material ${name} não existe na peça ${piece.name}`);
  return mesh;
}

/** Troca o material por uma cópia, para acender uma peça sem acender as outras. */
function ownMaterial(piece: Object3D, name: string): MeshStandardMaterial {
  const mesh = meshWithMaterial(piece, name);
  if (!(mesh.material instanceof MeshStandardMaterial)) {
    throw new TypeError(`Material ${name} não emite luz`);
  }
  const material = mesh.material.clone();
  mesh.material = material;
  return material;
}
