import {
  Bone,
  type BufferGeometry,
  Float32BufferAttribute,
  type Material,
  Matrix4,
  Mesh,
  type Object3D,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Uint16BufferAttribute,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toFloatGeometry } from '../scene/bakeMeshes';

/** As malhas com este material, sempre na mesma ordem em qualquer cópia do modelo. */
function partsOf(model: Object3D, materialName: string): readonly Mesh[] {
  const parts: Mesh[] = [];
  model.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const mesh = object as Mesh;
    if (!Array.isArray(mesh.material) && mesh.material.name === materialName) parts.push(mesh);
  });
  return parts;
}

/** Uma geometria com todas as peças; cada vértice sabe de qual veio. Quem recebe a libera. */
export function mergeParts(model: Object3D, materialName: string): BufferGeometry {
  const geometries = partsOf(model, materialName).map((part, index) => {
    const geometry = toFloatGeometry(part.geometry);
    const { count } = geometry.getAttribute('position');
    const all = Array.from({ length: count });
    const bones = all.flatMap(() => [index, 0, 0, 0]);
    const weights = all.flatMap(() => [1, 0, 0, 0]);
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(bones, 4));
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
    return geometry;
  });
  const merged = mergeGeometries(geometries);
  for (const geometry of geometries) geometry.dispose();
  return merged;
}

/**
 * Troca as peças soltas por uma malha só, em que cada peça segue o próprio osso. A animação é a
 * mesma, e a placa de vídeo recebe uma ordem de desenho em vez de uma por peça.
 */
export function rigParts(
  model: Object3D,
  materialName: string,
  geometry: BufferGeometry,
  reach: number,
): SkinnedMesh {
  const parts = partsOf(model, materialName);
  const bones = parts.map((part) => {
    const bone = new Bone();
    part.add(bone);
    // Continua sendo animada, mas quem aparece é a malha única.
    part.visible = false;
    return bone;
  });
  const material = parts[0]?.material as Material | undefined;
  if (!material) throw new Error(`O modelo não tem peças de ${materialName}`);
  const mesh = new SkinnedMesh(geometry, material);
  model.add(mesh);
  model.updateMatrixWorld(true);
  const stillInPlace = bones.map(() => new Matrix4());
  mesh.bind(new Skeleton(bones, stillInPlace), new Matrix4());
  // Fixa: recalcular a cada pose custaria mais do que desenhar um pouco além da borda.
  mesh.boundingSphere = new Sphere(new Vector3(0, reach / 2, 0), reach);
  return mesh;
}
