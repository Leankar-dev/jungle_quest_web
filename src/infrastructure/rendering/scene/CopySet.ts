import {
  type BufferGeometry,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  type Material,
  type Object3D,
} from 'three';

const NUMBERS_PER_MATRIX = 16;

export interface CopyPart {
  readonly geometry: BufferGeometry;
  readonly material: Material;
  /** Material da sombra, quando o comum não serve (folha recortada, vento). */
  readonly depth?: Material | null;
}

/**
 * As cópias desenhadas neste quadro, escolhidas entre todas. Quem escolhe chama `begin`, `add`
 * para cada uma e `end`; a placa de vídeo só recebe a lista quando ela muda.
 */
export class CopySet {
  readonly meshes: readonly InstancedMesh[];
  private readonly matrices: InstancedBufferAttribute;
  private readonly drawn: Int32Array;
  private count = 0;
  private changed = false;

  constructor(
    private readonly all: Float32Array,
    parts: readonly CopyPart[],
  ) {
    const total = all.length / NUMBERS_PER_MATRIX;
    this.drawn = new Int32Array(total).fill(-1);
    // Tronco e folhas dividem a mesma lista: um envio só.
    this.matrices = new InstancedBufferAttribute(new Float32Array(all.length), NUMBERS_PER_MATRIX);
    this.matrices.setUsage(DynamicDrawUsage);
    this.meshes = parts.map(({ geometry, material, depth }) => {
      const mesh = new InstancedMesh(geometry, material, 0);
      mesh.instanceMatrix = this.matrices;
      // Quem está fora da tela já não entra na lista.
      mesh.frustumCulled = false;
      if (depth) mesh.customDepthMaterial = depth;
      return mesh;
    });
  }

  addTo(scene: Object3D): void {
    if (this.meshes.length > 0) scene.add(...this.meshes);
  }

  begin(): void {
    this.count = 0;
    this.changed = false;
  }

  add(index: number): void {
    if (this.drawn[this.count] !== index) {
      this.drawn[this.count] = index;
      const from = index * NUMBERS_PER_MATRIX;
      const to = this.count * NUMBERS_PER_MATRIX;
      const target = this.matrices.array;
      for (let i = 0; i < NUMBERS_PER_MATRIX; i++) target[to + i] = this.all[from + i] ?? 0;
      this.changed = true;
    }
    this.count++;
  }

  end(): void {
    for (const mesh of this.meshes) {
      mesh.count = this.count;
      mesh.visible = this.count > 0;
    }
    if (!this.changed) return;
    this.matrices.clearUpdateRanges();
    this.matrices.addUpdateRange(0, this.count * NUMBERS_PER_MATRIX);
    this.matrices.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of this.meshes) {
      mesh.removeFromParent();
      mesh.dispose();
    }
  }
}
