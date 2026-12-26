import {
  DodecahedronGeometry,
  Euler,
  InstancedMesh,
  type Material,
  Matrix4,
  type Object3D,
  Quaternion,
  Vector3,
} from 'three';
import { type CombatCue, type GameEventBus } from '@application/events/GameEvent';
import { type QualitySettings } from '../quality';
import { type StageContent } from '../scene/Stage';

const CAPACITY = 36;
const GRAVITY = 15;
const SECONDS = 1.7;
const SHRINK_SECONDS = 0.35;
/** Pedras que o impacto arranca do chão. */
const COUNT_OF: Readonly<Partial<Record<CombatCue, number>>> = {
  boss_rise: 12,
  boss_slam: 14,
  stone_burst: 7,
};

interface Rock {
  readonly from: Vector3;
  readonly velocity: Vector3;
  readonly spin: Vector3;
  size: number;
  age: number;
}

/** Lascas de pedra de verdade, com luz e sombra, nos golpes do chefe. */
export class Debris implements StageContent {
  private readonly geometry = new DodecahedronGeometry(1, 0);
  private readonly mesh: InstancedMesh;
  private readonly rocks: readonly Rock[] = Array.from({ length: CAPACITY }, () => ({
    from: new Vector3(),
    velocity: new Vector3(),
    spin: new Vector3(),
    size: 0,
    age: SECONDS,
  }));
  private readonly cancel: () => void;
  private next = 0;
  private density = 1;
  private readonly matrix = new Matrix4();
  private readonly place = new Vector3();
  private readonly turn = new Quaternion();
  private readonly angles = new Euler();
  private readonly scale = new Vector3();

  constructor(
    scene: Object3D,
    private readonly material: Material,
    events: GameEventBus,
  ) {
    this.mesh = new InstancedMesh(this.geometry, material, CAPACITY);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.cancel = events.on('CombatCue', ({ cue, position }) => {
      const count = Math.ceil((COUNT_OF[cue] ?? 0) * this.density);
      for (let i = 0; i < count; i++) this.throwRock(position);
    });
  }

  update(deltaSeconds: number): void {
    this.mesh.visible = this.rocks.some(({ age }) => age < SECONDS);
    if (!this.mesh.visible) return;
    this.rocks.forEach((rock, i) => {
      rock.age += deltaSeconds;
      const { from, velocity, spin, age, size } = rock;
      const height = Math.max(0, velocity.y * age - (GRAVITY * age ** 2) / 2);
      // Depois de cair, para onde caiu.
      const rolling = Math.min(age, (2 * velocity.y) / GRAVITY);
      this.place.set(from.x + velocity.x * rolling, from.y + height, from.z + velocity.z * rolling);
      this.angles.set(spin.x * rolling, spin.y * rolling, spin.z * rolling);
      this.turn.setFromEuler(this.angles);
      const left = Math.min(1, Math.max(0, (SECONDS - age) / SHRINK_SECONDS));
      this.scale.set(size, size * 0.7, size * 0.85).multiplyScalar(left);
      this.mesh.setMatrixAt(i, this.matrix.compose(this.place, this.turn, this.scale));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  applyQuality({ particles }: QualitySettings): void {
    this.density = particles;
  }

  dispose(): void {
    this.cancel();
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }

  private throwRock({ x, y, z }: { x: number; y: number; z: number }): void {
    const rock = this.rocks[this.next];
    this.next = (this.next + 1) % CAPACITY;
    if (!rock) return;
    const angle = Math.random() * Math.PI * 2;
    const speed = 1.5 + Math.random() * 3.5;
    rock.from.set(x + Math.sin(angle) * 0.5, y, z + Math.cos(angle) * 0.5);
    rock.velocity.set(Math.sin(angle) * speed, 3 + Math.random() * 4, Math.cos(angle) * speed);
    rock.spin.set(Math.random() * 14 - 7, Math.random() * 14 - 7, Math.random() * 14 - 7);
    rock.size = 0.05 + Math.random() * 0.13;
    rock.age = 0;
  }
}
