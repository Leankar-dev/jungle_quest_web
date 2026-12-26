import { Group, MathUtils, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { rampBox } from '@infrastructure/levels/rampBox';
import { cloneModel, modelOf } from '../assets/threeAssets';
import { createSurfaceMaterial, surfaceOf } from '../materials/surfaceMaterial';
import { createBoxGeometry } from '../scene/createBox';
import { type BuildContext } from './elementBuilders';
import { CHEST, ICE } from './levelAssets';
import { addPieces, placeAt } from './pieces';

type SpecialContext = Omit<BuildContext, 'camera'>;

/** O que só existe nas fases especiais. */
export function buildSpecial(context: SpecialContext): void {
  buildRamps(context);
  buildChest(context);
}

const RAMP_TILE_METERS = 5;
/** O baú do pacote tem 0,96 m de largura: maior, ele é visto do começo do último trecho. */
const CHEST_SCALE = 1.65;
/** A dobradiça: atrás e no alto da base. O modelo gira pelo meio da tampa, e ela sairia voando. */
const HINGE = { y: 0.42, z: -0.26 } as const;
const LID_OPEN = -1.95;
const LID_SECONDS = 0.8;
const TREASURE = { width: 0.78, depth: 0.4, y: 0.37 } as const;

function buildRamps({ stage, bundle, layout }: SpecialContext): void {
  const { ramps } = layout.terrain;
  if (ramps.length === 0) return;
  const material = createSurfaceMaterial(surfaceOf(bundle, ICE));
  material.roughness = 0.6;
  material.envMapIntensity = 1.5;
  const meshes = ramps.map((ramp) => {
    const { size, position, tilt } = rampBox(ramp);
    const mesh = new Mesh(createBoxGeometry(size, RAMP_TILE_METERS), material);
    mesh.position.copy(position);
    mesh.rotation.x = tilt;
    mesh.castShadow = mesh.receiveShadow = true;
    stage.scene.add(mesh);
    return mesh;
  });
  stage.add({
    dispose: () => {
      for (const mesh of meshes) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
      material.dispose();
    },
  });
}

function buildChest({ stage, bundle, layout, view }: SpecialContext): void {
  const { exit } = layout;
  if (exit?.kind !== 'chest') return;
  const chest = cloneModel(modelOf(bundle, CHEST));
  const lid = chest.getObjectByName('treasure_chest_lid');
  if (!lid) throw new Error('O baú não tem tampa');
  placeAt(chest, exit.position, exit.turnDegrees);
  chest.scale.setScalar(CHEST_SCALE);
  const hinge = new Group();
  hinge.position.set(0, HINGE.y, HINGE.z);
  lid.parent?.add(hinge);
  lid.position.sub(hinge.position);
  hinge.add(lid);

  const geometry = new PlaneGeometry(TREASURE.width, TREASURE.depth).rotateX(-Math.PI / 2);
  // Acima de 1: brilha no pós-processamento.
  const material = new MeshBasicMaterial();
  material.color.setRGB(3.2, 1.9, 0.45);
  const treasure = new Mesh(geometry, material);
  treasure.position.y = TREASURE.y;
  hinge.parent?.add(treasure);
  addPieces(stage, [chest], [material]);
  stage.add({
    update: () => {
      const seconds = view.secondsSinceGoal;
      const opened = seconds === null ? 0 : MathUtils.smoothstep(seconds / LID_SECONDS, 0, 1);
      hinge.rotation.x = LID_OPEN * opened;
      treasure.visible = opened > 0;
    },
    dispose: () => {
      geometry.dispose();
    },
  });
}
