import { type BufferGeometry, Group, Mesh, type Object3D, Vector3 } from 'three';
import { BARREL } from '@application/systems/combat/combatConfig';
import { type Barrel } from '@application/systems/combat/Barrel';
import { type BakedPart, bakeMeshes } from '../scene/bakeMeshes';
import { type StageContent } from '../scene/Stage';

const WHOLE = 'wooden_barrels_01_barrel01';
/** Do modelo, os pedaços que se leem de longe; as lascas miúdas ficam de fora. */
const PIECES = ['01', '02', '03', '04', '05', '06', '07', '08', '10', '13', '14'].map(
  (number) => `wooden_barrels_01_piece${number}`,
);
const GRAVITY = 14;
const FLIGHT_SECONDS = 0.55;
const SHRINK_SECONDS = 0.6;

/** Geometria pronta, dividida por todos os barris da fase. */
export class BarrelParts {
  readonly whole: readonly BakedPart[];
  readonly pieces: readonly (readonly BakedPart[])[];

  constructor(model: Object3D) {
    this.whole = bakeMeshes(model, [WHOLE]);
    this.pieces = PIECES.map((name) => bakeMeshes(model, [name]));
  }

  dispose(): void {
    const geometries: BufferGeometry[] = [this.whole, ...this.pieces]
      .flat()
      .map(({ geometry }) => geometry);
    for (const geometry of geometries) geometry.dispose();
  }
}

/** Troca o barril pelos destroços e os recolhe depois de 3 s. */
export class BarrelView implements StageContent {
  private readonly whole = new Group();
  private readonly debris = new Group();
  private readonly pieces: readonly { readonly object: Object3D; readonly velocity: Vector3 }[];

  constructor(
    private readonly scene: Object3D,
    parts: BarrelParts,
    private readonly barrel: Pick<Barrel, 'element' | 'secondsBroken'>,
  ) {
    this.whole.add(...toMeshes(parts.whole));
    this.pieces = parts.pieces.map((part, i) => {
      const object = new Group().add(...toMeshes(part));
      const angle = (i / parts.pieces.length) * Math.PI * 2;
      const outward = 1.1 + (i % 3) * 0.5;
      const velocity = new Vector3(
        Math.sin(angle) * outward,
        2.4 + (i % 4) * 0.5,
        Math.cos(angle) * outward,
      );
      return { object, velocity };
    });
    this.debris.add(...this.pieces.map(({ object }) => object));
    this.debris.visible = false;
    for (const group of [this.whole, this.debris]) {
      group.position.copy(barrel.element.position);
      scene.add(group);
    }
  }

  update(): void {
    const seconds = this.barrel.secondsBroken;
    this.whole.visible = seconds === null;
    this.debris.visible = seconds !== null && seconds < BARREL.debrisSeconds;
    if (seconds === null || !this.debris.visible) return;
    const size = Math.min(1, (BARREL.debrisSeconds - seconds) / SHRINK_SECONDS);
    const flight = Math.min(seconds, FLIGHT_SECONDS);
    this.pieces.forEach(({ object, velocity }, i) => {
      const height = 0.4 + velocity.y * flight - (GRAVITY * flight ** 2) / 2;
      object.position.set(velocity.x * flight, Math.max(0, height), velocity.z * flight);
      // Gira no ar e termina deitado, como no modelo.
      object.rotation.set((FLIGHT_SECONDS - flight) * (6 + i), i, 0);
      object.scale.setScalar(size);
    });
  }

  dispose(): void {
    this.scene.remove(this.whole, this.debris);
  }
}

const toMeshes = (parts: readonly BakedPart[]): Mesh[] =>
  parts.map(({ geometry, material }) => {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  });
