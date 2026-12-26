import {
  DoubleSide,
  InstancedMesh,
  type Material,
  Matrix4,
  MeshDepthMaterial,
  type Object3D,
  Quaternion,
  type Scene,
  Vector3,
} from 'three';
import { type RandomSource } from '@application/ports/RandomSource';
import { applyWind, type Wind } from '../materials/wind';
import { bakeMeshes } from './bakeMeshes';
import { type GroundPoint } from './scatter';

export interface PlantOptions {
  readonly model: Object3D;
  /** Nós que formam uma planta, por exemplo tronco e folhas. */
  readonly nodes: readonly string[];
  readonly points: readonly GroundPoint[];
  readonly scale: readonly [min: number, max: number];
  readonly heightAt: (x: number, z: number) => number;
  readonly random: RandomSource;
  /** Pedras e tocos não balançam. */
  readonly wind?: Wind;
  /** Enterra um pouco a base, para não flutuar em terreno inclinado. Em metros. */
  readonly sink?: number;
  /** Plantas rasteiras quase não fazem sombra visível, mas custariam um desenho a mais. */
  readonly castShadow?: boolean;
}

const LEAF_CUTOFF = 0.5;
const UP = new Vector3(0, 1, 0);

/** Muitas plantas iguais em poucas ordens de desenho (InstancedMesh). */
export class Vegetation {
  private readonly meshes: InstancedMesh[] = [];
  private readonly ownMaterials: Material[] = [];

  constructor(private readonly scene: Scene) {}

  add(options: PlantOptions): void {
    const { points, wind, castShadow = true } = options;
    if (points.length === 0) return;
    const matrices = placementMatrices(options);

    const parts = bakeMeshes(options.model, options.nodes);
    const height = Math.max(...parts.map(({ geometry }) => geometry.boundingBox?.max.y ?? 0));
    for (const part of parts) {
      const material = part.material.clone();
      this.ownMaterials.push(material);
      if (material.transparent || material.alphaTest > 0) useCutout(material);
      if (wind) applyWind(material, wind, height);

      const mesh = new InstancedMesh(part.geometry, material, points.length);
      matrices.forEach((matrix, index) => {
        mesh.setMatrixAt(index, matrix);
      });
      mesh.computeBoundingSphere();
      mesh.receiveShadow = true;
      mesh.castShadow = castShadow;
      if (wind && castShadow) {
        // Recorte e vento também na sombra: sem o recorte, cada folha projetaria um retângulo.
        const depth = new MeshDepthMaterial({ side: DoubleSide });
        depth.map = 'map' in material ? (material.map as MeshDepthMaterial['map']) : null;
        depth.alphaTest = material.alphaTest;
        applyWind(depth, wind, height);
        mesh.customDepthMaterial = depth;
        this.ownMaterials.push(depth);
      }
      this.meshes.push(mesh);
      this.scene.add(mesh);
    }
  }

  /** Os pontos já vêm sorteados, então desenhar só os primeiros rareia por igual. */
  setDensity(fraction: number): void {
    for (const mesh of this.meshes) {
      mesh.count = Math.ceil(mesh.instanceMatrix.count * fraction);
    }
  }

  dispose(): void {
    for (const mesh of this.meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.dispose();
    }
    // Só os clones de material; as texturas são do modelo, que o AssetLoader libera.
    for (const material of this.ownMaterials) material.dispose();
  }
}

/** Folha semitransparente exige ordenar tudo por distância. Recortar resolve e aceita sombra. */
function useCutout(material: Material): void {
  material.transparent = false;
  material.depthWrite = true;
  material.alphaTest = LEAF_CUTOFF;
  material.side = DoubleSide;
}

function placementMatrices(options: PlantOptions): readonly Matrix4[] {
  const { points, scale, heightAt, random, sink = 0.03 } = options;
  const rotation = new Quaternion();
  const position = new Vector3();
  const size = new Vector3();
  return points.map(({ x, z }) => {
    rotation.setFromAxisAngle(UP, random.next() * Math.PI * 2);
    size.setScalar(scale[0] + random.next() * (scale[1] - scale[0]));
    position.set(x, heightAt(x, z) - sink, z);
    return new Matrix4().compose(position, rotation, size);
  });
}
