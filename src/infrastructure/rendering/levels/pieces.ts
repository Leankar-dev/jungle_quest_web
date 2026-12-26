import {
  Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  type Vector3,
} from 'three';
import { type Vec3 } from '@domain/shared/Vec3';
import { enableShadows } from '../materials/surfaceMaterial';
import { type Stage } from '../scene/Stage';

const FLOAT_HEIGHT = 0.08;

/** Geometria é do AssetLoader; aqui só se liberam os materiais clonados. */
export function addPieces(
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

export function floatAt(target: Vector3, { x, y, z }: Vec3, seconds: number, index: number): void {
  target.set(x, y + Math.sin(seconds * 2 + index) * FLOAT_HEIGHT, z);
}

export function placeAt(piece: Object3D, position: Vec3, turnDegrees: number): void {
  piece.position.copy(position);
  piece.rotation.y = (turnDegrees * Math.PI) / 180;
}

/** Cópia de uma peça do kit; geometria e materiais continuam compartilhados. */
export function pieceOf(kit: Object3D, name: string): Object3D {
  const piece = kit.getObjectByName(name);
  if (!piece) throw new Error(`Peça ${name} não existe no kit`);
  return piece.clone();
}

export function meshWithMaterial(piece: Object3D, name: string): Mesh {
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
export function ownMaterial(piece: Object3D, name: string): MeshStandardMaterial {
  const mesh = meshWithMaterial(piece, name);
  if (!(mesh.material instanceof MeshStandardMaterial)) {
    throw new TypeError(`Material ${name} não emite luz`);
  }
  const material = mesh.material.clone();
  mesh.material = material;
  return material;
}
