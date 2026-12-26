import {
  type BufferGeometry,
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
import { applyLayers, type SurfaceLayers } from '../materials/surfaceLayers';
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

/** Cópias com o lugar já decidido por quem chama. */
export interface PlantCopies extends Pick<PlantOptions, 'model' | 'nodes' | 'wind' | 'castShadow'> {
  readonly matrices: readonly Matrix4[];
  /** Desenha todas em qualquer qualidade: onde há colisor, precisa haver imagem. */
  readonly essential?: boolean;
  /** Além desta distância da câmera, some. Em metros. */
  readonly maxDistance?: number;
  /** Cristal: continua transparente, em vez de virar recorte como as folhas. */
  readonly isGlass?: boolean;
  readonly layers?: SurfaceLayers;
}

interface PlantMesh {
  readonly mesh: InstancedMesh;
  readonly essential: boolean;
  readonly maxDistance: number;
}

/** Lado dos blocos em que as cópias são separadas: cada um pode sumir sem os outros. */
const CELL_METERS = 24;
const LEAF_CUTOFF = 0.5;
const UP = new Vector3(0, 1, 0);

/** Muitas plantas iguais em poucas ordens de desenho (InstancedMesh). */
export class Vegetation {
  private readonly plants: PlantMesh[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly ownMaterials: Material[] = [];

  constructor(private readonly scene: Scene) {}

  add(options: PlantOptions): void {
    this.addCopies({ ...options, matrices: placementMatrices(options) });
  }

  addCopies({ model, nodes, matrices, wind, ...options }: PlantCopies): void {
    const { castShadow = true, essential = false, maxDistance = Infinity } = options;
    const { isGlass = false, layers = {} } = options;
    if (matrices.length === 0) return;
    // Sem distância máxima não há o que separar: um desenho só para todas.
    const cells = maxDistance === Infinity ? [matrices] : splitByCell(matrices);

    const parts = bakeMeshes(model, nodes);
    const height = Math.max(...parts.map(({ geometry }) => geometry.boundingBox?.max.y ?? 0));
    for (const part of parts) {
      const material = part.material.clone();
      this.ownMaterials.push(material);
      this.geometries.push(part.geometry);
      const isLeaf = material.transparent || material.alphaTest > 0;
      if (isLeaf && !isGlass) useCutout(material);
      if (wind) applyWind(material, wind, height);
      applyLayers(material, layers);
      const depth = wind && castShadow ? this.createDepthMaterial(material, wind, height) : null;

      for (const cell of cells) {
        const mesh = new InstancedMesh(part.geometry, material, cell.length);
        cell.forEach((matrix, index) => {
          mesh.setMatrixAt(index, matrix);
        });
        mesh.computeBoundingSphere();
        mesh.receiveShadow = true;
        mesh.castShadow = castShadow;
        if (depth) mesh.customDepthMaterial = depth;
        this.plants.push({ mesh, essential, maxDistance });
        this.scene.add(mesh);
      }
    }
  }

  /** Os pontos já vêm sorteados, então desenhar só os primeiros rareia por igual. */
  setDensity(fraction: number): void {
    for (const { mesh, essential } of this.plants) {
      mesh.count = Math.ceil(mesh.instanceMatrix.count * (essential ? 1 : fraction));
    }
  }

  /** Esconde os blocos distantes. Chame a cada quadro. */
  hideFar(camera: Vector3): void {
    for (const { mesh, maxDistance } of this.plants) {
      const { boundingSphere } = mesh;
      if (!boundingSphere) continue;
      mesh.visible = boundingSphere.center.distanceTo(camera) - boundingSphere.radius < maxDistance;
    }
  }

  dispose(): void {
    for (const { mesh } of this.plants) {
      mesh.removeFromParent();
      mesh.dispose();
    }
    for (const geometry of this.geometries) geometry.dispose();
    // Só os clones de material; as texturas são do modelo, que o AssetLoader libera.
    for (const material of this.ownMaterials) material.dispose();
  }

  /** Recorte e vento também na sombra: sem o recorte, cada folha projetaria um retângulo. */
  private createDepthMaterial(material: Material, wind: Wind, height: number): MeshDepthMaterial {
    const depth = new MeshDepthMaterial({ side: DoubleSide });
    depth.map = 'map' in material ? (material.map as MeshDepthMaterial['map']) : null;
    depth.alphaTest = material.alphaTest;
    applyWind(depth, wind, height);
    this.ownMaterials.push(depth);
    return depth;
  }
}

function splitByCell(matrices: readonly Matrix4[]): readonly (readonly Matrix4[])[] {
  const cells = new Map<string, Matrix4[]>();
  const position = new Vector3();
  for (const matrix of matrices) {
    position.setFromMatrixPosition(matrix);
    const cellOf = (value: number) => String(Math.floor(value / CELL_METERS));
    const key = `${cellOf(position.x)},${cellOf(position.z)}`;
    const cell = cells.get(key) ?? [];
    cells.set(key, cell);
    cell.push(matrix);
  }
  return [...cells.values()];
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
