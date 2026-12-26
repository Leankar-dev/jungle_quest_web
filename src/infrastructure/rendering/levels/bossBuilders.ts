import {
  Box3,
  BoxGeometry,
  CircleGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Vector3,
} from 'three';
import { groundSurface } from '@application/levels/surfaces';
import { CHARGE, PILLAR, STONE } from '@application/systems/boss/bossConfig';
import { modelOf } from '../assets/threeAssets';
import { GolemView } from '../characters/GolemView';
import { ShockRing } from '../effects/ShockRing';
import { createSurfaceMaterial, surfaceOf } from '../materials/surfaceMaterial';
import { createBoxGeometry } from '../scene/createBox';
import { createPatchGeometry } from '../scene/createPatch';
import { type BuildContext } from './elementBuilders';
import { changesArena, golemOf, ICE, kitOf, structureOf } from './levelAssets';
import { type BossView } from './LevelView';
import { addPieces, pieceOf } from './pieces';

type BossContext = Omit<BuildContext, 'camera'> & { readonly boss: BossView };

/** Uma peça por elemento da luta. */
const BOSS_BUILDERS: Readonly<Record<string, (context: BossContext) => void>> = {
  golem: buildGolem,
  pillars: buildPillars,
  wave: ({ stage, boss }) => {
    stage.add(new ShockRing(stage.scene, boss.wave, stage.theme.warning.spark));
  },
  stones: buildStones,
  chargeLane: buildChargeLane,
  frost: buildFrost,
};

export function buildBoss(context: Omit<BuildContext, 'camera'>): void {
  const { boss } = context.view;
  if (!boss) return;
  for (const build of Object.values(BOSS_BUILDERS)) build({ ...context, boss });
}

const PILLAR_TILE_METERS = 2;
const CHUNKS_PER_PILLAR = 9;
const CHUNK = { size: 0.75, speed: 3.6, lift: 3, gravity: 12, seconds: 1.5 } as const;
const MARK_LIFT = 0.05;
/** Nesta reta final a marca muda de cor: é a hora de rebater. */
const RETURN_WINDOW_SECONDS = 0.42;
const FROST_TILE_METERS = 4;
const AXIS = new Vector3(0.6, 0.5, 0.62).normalize();

/** A pedra do kit no tamanho em que ela fere. */
function stoneOf({ bundle, layout }: BossContext): Object3D {
  const piece = pieceOf(modelOf(bundle, kitOf(layout.world)).scene, 'projectile');
  const size = new Box3().setFromObject(piece).getSize(new Vector3());
  piece.scale.multiplyScalar((STONE.radius * 2) / Math.max(size.x, size.y, size.z));
  piece.position.set(0, 0, 0);
  const holder = new Group();
  holder.add(piece);
  return holder;
}

function buildGolem(context: BossContext): void {
  const { stage, bundle, layout, boss } = context;
  const model = modelOf(bundle, golemOf(layout.world));
  stage.add(new GolemView(stage.scene, model, boss, stage.theme.warning, stoneOf(context)));
}

function buildPillars({ stage, bundle, layout, boss }: BossContext): void {
  const { pillars } = boss.mover;
  if (pillars.length === 0) return;
  const { size, height } = PILLAR;
  const material = createSurfaceMaterial(surfaceOf(bundle, structureOf(layout.world)));
  const geometry = createBoxGeometry({ x: size, y: height, z: size }, PILLAR_TILE_METERS);
  const chunkGeometry = new BoxGeometry(CHUNK.size, CHUNK.size, CHUNK.size);
  const chunks = new InstancedMesh(chunkGeometry, material, pillars.length * CHUNKS_PER_PILLAR);
  chunks.frustumCulled = false;
  const columns = pillars.map((pillar) => ({ pillar, mesh: new Mesh(geometry, material) }));
  for (const mesh of [chunks, ...columns.map((column) => column.mesh)]) {
    mesh.castShadow = mesh.receiveShadow = true;
    stage.scene.add(mesh);
  }
  const matrix = new Matrix4();
  const place = new Vector3();
  const turn = new Quaternion();
  const scale = new Vector3();
  stage.add({
    update: () => {
      let isBreaking = false;
      columns.forEach(({ pillar, mesh }, row) => {
        const { risen, phase, secondsInPhase, element } = pillar;
        mesh.visible = risen > 0;
        mesh.position.copy(element.position);
        mesh.position.y += height / 2 - (1 - risen) * height;
        const life = phase === 'gone' ? secondsInPhase / CHUNK.seconds : 1;
        isBreaking ||= life < 1;
        for (let i = 0; i < CHUNKS_PER_PILLAR; i++) {
          // Cada pedaço sai de uma altura e para um lado, sempre do mesmo jeito.
          const angle = i * 2.4 + row;
          const level = ((i % 3) + 0.5) * (height / 3);
          const away = CHUNK.speed * (0.4 + (i % 4) * 0.2) * secondsInPhase;
          const fall = CHUNK.lift * secondsInPhase - (CHUNK.gravity * secondsInPhase ** 2) / 2;
          place.copy(element.position);
          place.x += Math.cos(angle) * away;
          place.z += Math.sin(angle) * away;
          place.y += Math.max(CHUNK.size / 3, level + fall);
          turn.setFromAxisAngle(AXIS, angle + Math.min(secondsInPhase, 1) * 4);
          scale.setScalar(life < 1 ? 1 - Math.max(0, life - 0.7) / 0.3 : 0);
          chunks.setMatrixAt(row * CHUNKS_PER_PILLAR + i, matrix.compose(place, turn, scale));
        }
      });
      chunks.visible = isBreaking;
      chunks.instanceMatrix.needsUpdate = true;
    },
    dispose: () => {
      for (const { mesh } of columns) mesh.removeFromParent();
      chunks.removeFromParent();
      chunks.dispose();
      geometry.dispose();
      chunkGeometry.dispose();
      material.dispose();
    },
  });
}

/** Cada pedra tem a sua marca: um aro no tamanho do estrago, que se enche até ela cair. */
function buildStones(context: BossContext): void {
  const { stage, boss } = context;
  const ringGeometry = new RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2);
  const discGeometry = new CircleGeometry(0.9, 40).rotateX(-Math.PI / 2);
  const warning = new Color(stage.theme.warning.light);
  const returnable = new Color(...stage.theme.energy);
  const stones = boss.stones.items.map((stone) => {
    const material = new MeshBasicMaterial({ transparent: true, depthWrite: false });
    const discMaterial = new MeshBasicMaterial({ transparent: true, depthWrite: false });
    const ring = new Mesh(ringGeometry, material);
    const disc = new Mesh(discGeometry, discMaterial);
    ring.scale.setScalar(STONE.splashRadius);
    discMaterial.opacity = 0.4;
    stage.scene.add(ring, disc);
    return { stone, piece: stoneOf(context), ring, disc, material, discMaterial };
  });
  addPieces(
    stage,
    stones.map(({ piece }) => piece),
  );
  let seconds = 0;
  stage.add({
    update: (deltaSeconds, alpha) => {
      seconds += deltaSeconds;
      for (const { stone, piece, ring, disc, material, discMaterial } of stones) {
        const { state, previous, position, target, secondsLeft, flightSeconds } = stone;
        piece.visible = state !== 'idle';
        ring.visible = disc.visible = state === 'flying';
        if (state === 'idle') continue;
        piece.position.lerpVectors(previous, position, alpha);
        piece.rotation.set(seconds * 6, seconds * 3, 0);
        ring.position.set(target.x, target.y + MARK_LIFT, target.z);
        disc.position.copy(ring.position);
        disc.scale.setScalar(
          STONE.splashRadius * Math.min(1, Math.max(0.05, 1 - secondsLeft / flightSeconds)),
        );
        const isTime = boss.returnsStones && secondsLeft <= RETURN_WINDOW_SECONDS;
        material.color.copy(isTime ? returnable : warning);
        discMaterial.color.copy(material.color);
      }
    },
    dispose: () => {
      ringGeometry.dispose();
      discGeometry.dispose();
      for (const { ring, disc, material, discMaterial } of stones) {
        ring.removeFromParent();
        disc.removeFromParent();
        material.dispose();
        discMaterial.dispose();
      }
    },
  });
}

/** A faixa por onde ele vai correr, até a borda da arena. */
function buildChargeLane({ stage, layout, boss }: BossContext): void {
  const arena = layout.boss;
  if (!arena || !boss.attacks.has('charge')) return;
  // Começa no zero e cresce para +Z, que é para onde o modelo olha.
  const geometry = new PlaneGeometry(CHARGE.hitRadius * 2, 1)
    .rotateX(-Math.PI / 2)
    .translate(0, 0, 0.5);
  const material = new MeshBasicMaterial({
    color: stage.theme.warning.light,
    transparent: true,
    depthWrite: false,
  });
  const lane = new Mesh(geometry, material);
  stage.scene.add(lane);
  stage.add({
    update: (_deltaSeconds, alpha) => {
      const { phase, attack, position, facing, secondsInPhase } = boss.frameAt(alpha);
      lane.visible = attack === 'charge' && phase === 'warning';
      if (!lane.visible) return;
      const [x, z] = [position.x - arena.position.x, position.z - arena.position.z];
      const along = x * Math.sin(facing) + z * Math.cos(facing);
      const toEdge = Math.sqrt(Math.max(0, along ** 2 + arena.radius ** 2 - x ** 2 - z ** 2));
      lane.position.set(position.x, position.y + MARK_LIFT, position.z);
      lane.rotation.y = facing;
      lane.scale.z = Math.max(0.1, Math.min(CHARGE.maxDistance, toEdge - along));
      material.opacity = Math.min(0.42, secondsInPhase * 0.8);
    },
    dispose: () => {
      lane.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  });
}

/** O gelo que toma o chão da arena na segunda metade da luta. */
function buildFrost({ stage, bundle, layout, view }: BossContext): void {
  const [ground] = layout.terrain.grounds;
  if (!ground || !changesArena(layout, 'ice_floor')) return;
  const geometry = createPatchGeometry(groundSurface(ground), FROST_TILE_METERS);
  const material = createSurfaceMaterial(surfaceOf(bundle, ICE));
  material.roughness = 0.55;
  material.envMapIntensity = 1.6;
  material.vertexColors = material.transparent = true;
  material.depthWrite = false;
  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;
  stage.scene.add(mesh);
  stage.add({
    update: () => {
      mesh.visible = view.world.frost > 0;
      material.opacity = view.world.frost;
    },
    dispose: () => {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  });
}
