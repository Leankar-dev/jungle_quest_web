import { Mesh, MeshStandardMaterial, type Object3D } from 'three';

/** Uma cópia do material que brilha, só desta criatura. Também liga as sombras. */
export function ownGlow(model: Object3D): MeshStandardMaterial {
  const meshes: Mesh[] = [];
  model.traverse((object) => {
    if (object instanceof Mesh) meshes.push(object as Mesh);
  });
  let own: MeshStandardMaterial | null = null;
  for (const mesh of meshes) {
    mesh.castShadow = mesh.receiveShadow = true;
    const { material } = mesh;
    if (!(material instanceof MeshStandardMaterial) || material.name !== 'glow') continue;
    own ??= material.clone();
    mesh.material = own;
  }
  if (!own) throw new Error('A criatura não tem o material glow');
  return own;
}
