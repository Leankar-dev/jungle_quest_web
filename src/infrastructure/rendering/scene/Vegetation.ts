import {
  type BufferGeometry,
  DoubleSide,
  Frustum,
  type Material,
  Matrix4,
  MeshDepthMaterial,
  type Object3D,
  type PerspectiveCamera,
  Quaternion,
  type Scene,
  Sphere,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { type RandomSource } from '@application/ports/RandomSource';
import { applyLayers, type SurfaceLayers } from '../materials/surfaceLayers';
import { applyWind, type Wind } from '../materials/wind';
import { type QualitySettings } from '../quality';
import { bakeMeshes, type BakedPart } from './bakeMeshes';
import { CopySet } from './CopySet';
import { createImpostor } from './Impostor';
import { SHADOW_ONLY_LAYER } from './layers';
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
  /** Até onde do jogador faz sombra, em metros. Zero: nunca. Sem valor: em toda a área do sol. */
  readonly shadowDistance?: number | undefined;
  /** A partir desta distância da câmera, vira uma imagem. Em metros. */
  readonly impostorFrom?: number | undefined;
  /** Nome do material que fica fora da sombra. */
  readonly shadowSkips?: string | undefined;
}

/** Cópias com o lugar já decidido por quem chama. */
export interface PlantCopies extends Pick<
  PlantOptions,
  'model' | 'nodes' | 'wind' | 'shadowDistance' | 'impostorFrom' | 'shadowSkips'
> {
  readonly matrices: readonly Matrix4[];
  /** Desenha todas em qualquer qualidade: onde há colisor, precisa haver imagem. */
  readonly essential?: boolean;
  /** Além desta distância da câmera, some. Em metros. */
  readonly maxDistance?: number;
  /** Cristal: continua transparente, em vez de virar recorte como as folhas. */
  readonly isGlass?: boolean;
  readonly layers?: SurfaceLayers;
}

export interface VegetationContext {
  readonly scene: Scene;
  readonly renderer: WebGLRenderer;
  readonly camera: PerspectiveCamera;
  /** O centro da área com sombra: o jogador. */
  readonly focus: Vector3;
  readonly sunDirection: Vector3;
}

/** Tudo de uma planta que não muda de um quadro para o outro. */
interface PlantGroup {
  readonly spheres: readonly Sphere[];
  /** De 0 a 1: a ordem em que cada cópia some quando a qualidade cai. */
  readonly ranks: readonly number[];
  readonly essential: boolean;
  readonly maxDistance: number;
  readonly impostorFrom: number;
  readonly shadowDistance: number;
  readonly near: CopySet;
  readonly far: CopySet | null;
  readonly shadow: CopySet | null;
}

/** Lado dos blocos em que as cópias se revezam para sumir: a mata rareia por igual. */
const CELL_METERS = 24;
const LEAF_CUTOFF = 0.5;
const UP = new Vector3(0, 1, 0);

/**
 * Muitas plantas iguais em uma ordem de desenho por peça. A cada quadro, entram só as que a câmera
 * vê; as que fazem sombra têm uma lista própria, porque a sombra de quem está atrás também aparece.
 */
export class Vegetation {
  private readonly groups: PlantGroup[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly ownMaterials: Material[] = [];
  private readonly impostors: { dispose(): void }[] = [];
  private density = 1;
  private shadowReach = 0;
  // Reaproveitados a cada quadro, para não gerar lixo de memória.
  private readonly frustum = new Frustum();
  private readonly view = new Matrix4();
  private readonly offset = new Vector3();

  constructor(private readonly context: VegetationContext) {}

  add(options: PlantOptions): void {
    this.addCopies({ ...options, matrices: placementMatrices(options) });
  }

  addCopies({ model, nodes, matrices, wind, ...options }: PlantCopies): void {
    const { shadowDistance = Infinity, essential = false, maxDistance = Infinity } = options;
    const { isGlass = false, layers = {}, impostorFrom = Infinity } = options;
    if (matrices.length === 0) return;

    const baked = bakeMeshes(model, nodes);
    const height = Math.max(...baked.map(({ geometry }) => geometry.boundingBox?.max.y ?? 0));
    const parts = baked.map((part) => {
      const material = part.material.clone();
      this.ownMaterials.push(material);
      this.geometries.push(part.geometry);
      const isLeaf = material.transparent || material.alphaTest > 0;
      if (isLeaf && !isGlass) useCutout(material);
      if (wind) applyWind(material, wind, height);
      applyLayers(material, layers);
      const depth = wind && shadowDistance > 0 ? this.createDepth(material, wind, height) : null;
      return { geometry: part.geometry, material, depth };
    });

    const all = new Float32Array(matrices.length * 16);
    matrices.forEach((matrix, i) => matrix.toArray(all, i * 16));
    const { scene } = this.context;
    const near = new CopySet(all, parts);
    for (const mesh of near.meshes) mesh.receiveShadow = true;
    const casters = parts.filter(({ material }) => material.name !== options.shadowSkips);
    const shadow = shadowDistance > 0 ? new CopySet(all, casters) : null;
    for (const mesh of shadow?.meshes ?? []) {
      mesh.castShadow = true;
      mesh.layers.set(SHADOW_ONLY_LAYER);
    }
    const far = Number.isFinite(impostorFrom)
      ? new CopySet(all, [this.createFar(baked, layers.snow)])
      : null;
    for (const set of [near, shadow, far]) set?.addTo(scene);

    const sphere = sphereOf(baked);
    this.groups.push({
      spheres: matrices.map((matrix) => sphere.clone().applyMatrix4(matrix)),
      ranks: ranksOf(matrices),
      ...{ essential, maxDistance, impostorFrom, shadowDistance, near, far, shadow },
    });
  }

  applyQuality({ vegetationDensity, shadowArea }: QualitySettings): void {
    this.density = vegetationDensity;
    // Até o canto do quadrado com sombra.
    this.shadowReach = (shadowArea / 2) * Math.SQRT2;
  }

  /** Escolhe o que aparece neste quadro. Chame depois de mover a câmera. */
  update(): void {
    const { camera } = this.context;
    camera.updateMatrixWorld();
    this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.view);
    for (const group of this.groups) this.choose(group);
  }

  dispose(): void {
    for (const { near, far, shadow } of this.groups) {
      for (const set of [near, far, shadow]) set?.dispose();
    }
    for (const geometry of this.geometries) geometry.dispose();
    // Só os clones de material; as texturas são do modelo, que o AssetLoader libera.
    for (const material of this.ownMaterials) material.dispose();
    for (const impostor of this.impostors) impostor.dispose();
  }

  private choose(group: PlantGroup): void {
    const { spheres, ranks, near, far, shadow, essential } = group;
    const { position } = this.context.camera;
    near.begin();
    far?.begin();
    shadow?.begin();
    for (let i = 0; i < spheres.length; i++) {
      const sphere = spheres[i];
      if (!sphere || (!essential && (ranks[i] ?? 0) >= this.density)) continue;
      const distance = sphere.center.distanceTo(position) - sphere.radius;
      if (distance > group.maxDistance) continue;
      if (this.frustum.intersectsSphere(sphere)) {
        (distance < group.impostorFrom ? near : (far ?? near)).add(i);
      }
      if (shadow && this.castsOnScreen(sphere, group.shadowDistance)) shadow.add(i);
    }
    near.end();
    far?.end();
    shadow?.end();
  }

  /** A sombra viaja na direção do sol: o que conta é a distância até a reta que passa pelo foco. */
  private castsOnScreen({ center, radius }: Sphere, shadowDistance: number): boolean {
    const { focus, sunDirection } = this.context;
    this.offset.subVectors(center, focus);
    if (this.offset.length() - radius > shadowDistance) return false;
    const along = this.offset.dot(sunDirection);
    const aside = Math.sqrt(Math.max(0, this.offset.lengthSq() - along * along));
    return aside - radius < this.shadowReach;
  }

  private createFar(parts: readonly BakedPart[], snow?: number) {
    const impostor = createImpostor(this.context.renderer, parts, snow);
    this.impostors.push(impostor);
    return impostor;
  }

  /** Recorte e vento também na sombra: sem o recorte, cada folha projetaria um retângulo. */
  private createDepth(material: Material, wind: Wind, height: number): MeshDepthMaterial {
    const depth = new MeshDepthMaterial({ side: DoubleSide });
    depth.map = 'map' in material ? (material.map as MeshDepthMaterial['map']) : null;
    depth.alphaTest = material.alphaTest;
    applyWind(depth, wind, height);
    this.ownMaterials.push(depth);
    return depth;
  }
}

/** Uma esfera em volta da planta inteira, com tronco e folhas. */
function sphereOf(parts: readonly BakedPart[]): Sphere {
  const sphere = new Sphere();
  sphere.makeEmpty();
  for (const { geometry } of parts) {
    geometry.computeBoundingSphere();
    if (geometry.boundingSphere) sphere.union(geometry.boundingSphere);
  }
  return sphere;
}

/** Dentro de cada bloco, a primeira cópia tem 0 e a última quase 1. */
function ranksOf(matrices: readonly Matrix4[]): readonly number[] {
  const position = new Vector3();
  const cellOf = (value: number) => String(Math.floor(value / CELL_METERS));
  const cells = matrices.map((matrix) => {
    position.setFromMatrixPosition(matrix);
    return `${cellOf(position.x)},${cellOf(position.z)}`;
  });
  const totals = new Map<string, number>();
  for (const cell of cells) totals.set(cell, (totals.get(cell) ?? 0) + 1);
  const seen = new Map<string, number>();
  return cells.map((cell) => {
    const order = seen.get(cell) ?? 0;
    seen.set(cell, order + 1);
    return order / (totals.get(cell) ?? 1);
  });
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
