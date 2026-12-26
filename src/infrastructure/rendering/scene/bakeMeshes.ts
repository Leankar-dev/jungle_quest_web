import { BufferAttribute, type BufferGeometry, type Material, Mesh, type Object3D } from 'three';

export interface BakedPart {
  /** Em metros, com a base no chão e centralizada. Quem recebe precisa liberá-la. */
  readonly geometry: BufferGeometry;
  /** Continua sendo do modelo original. */
  readonly material: Material;
}

/**
 * Junta os nós pedidos em peças prontas para repetir. Os modelos são compactados: a posição e a
 * escala do nó servem para descompactar os vértices. Zerar a posição do nó enterraria a planta;
 * por isso a transformação é aplicada aos vértices e só depois a peça é centralizada.
 */
export function bakeMeshes(root: Object3D, nodeNames: readonly string[]): readonly BakedPart[] {
  root.updateWorldMatrix(true, true);
  const parts: BakedPart[] = [];
  for (const name of nodeNames) {
    const node = root.getObjectByName(name);
    if (!node) throw new Error(`Nó ${name} não existe no modelo`);
    node.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      const mesh = object as Mesh;
      if (Array.isArray(mesh.material)) throw new Error(`${name}: malha com vários materiais`);
      const geometry = toFloatGeometry(mesh.geometry).applyMatrix4(mesh.matrixWorld);
      parts.push({ geometry, material: mesh.material });
    });
  }

  // O mesmo deslocamento para todas: tronco e folhas continuam encaixados.
  const first = parts[0]?.geometry;
  if (!first) throw new Error(`Nenhuma malha em ${nodeNames.join(', ')}`);
  first.computeBoundingBox();
  const box = first.boundingBox;
  if (!box) throw new Error('Malha vazia');
  const [x, z] = [(box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2];
  for (const { geometry } of parts) {
    geometry.translate(-x, 0, -z);
    geometry.computeBoundingBox();
  }
  return parts;
}

/** Vértices compactados são inteiros de 16 bits e não aguentariam a transformação. */
export function toFloatGeometry(source: BufferGeometry): BufferGeometry {
  const geometry = source.clone();
  for (const name of ['position', 'normal', 'tangent']) {
    const attribute = source.getAttribute(name) as BufferAttribute | undefined;
    if (!attribute) continue;
    const { count, itemSize } = attribute;
    const values = new Float32Array(count * itemSize);
    for (let i = 0; i < count; i++) {
      for (let axis = 0; axis < itemSize; axis++) {
        values[i * itemSize + axis] = attribute.getComponent(i, axis);
      }
    }
    geometry.setAttribute(name, new BufferAttribute(values, itemSize));
  }
  return geometry;
}
