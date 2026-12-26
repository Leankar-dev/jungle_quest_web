import {
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  type Object3D,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import { type Footing, type GameEventBus } from '@application/events/GameEvent';
import { type StageContent } from '../scene/Stage';

/** Mais que isto e a primeira já sumiu: a 7 m/s são 3 passos por segundo. */
const CAPACITY = 40;
const SECONDS = 12;
const LIFT = 0.02;
const SIZE = { width: 0.24, length: 0.5 } as const;
/** Só chão macio guarda a marca. A opacidade é a de uma sombra rasa. */
const DEPTH_OF: Readonly<Partial<Record<Footing, number>>> = { sand: 0.72, snow: 0.5 };
const UP = new Vector3(0, 1, 0);

/** Pegadas em um só desenho. A quadragésima primeira apaga a primeira. */
export class Footprints implements StageContent {
  private readonly geometry = new PlaneGeometry(SIZE.width, SIZE.length).rotateX(-Math.PI / 2);
  private readonly now = { value: 0 };
  private readonly material: ShaderMaterial;
  private readonly mesh: InstancedMesh;
  /** Nascimento, força e lado de cada uma. */
  private readonly marks = new InstancedBufferAttribute(new Float32Array(CAPACITY * 3), 3);
  private readonly cancel: () => void;
  private next = 0;
  private lastSeconds = -Infinity;

  constructor(scene: Object3D, events: GameEventBus) {
    this.geometry.setAttribute('mark', this.marks);
    this.material = new ShaderMaterial({
      uniforms: { now: this.now, seconds: { value: SECONDS } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.mesh = new InstancedMesh(this.geometry, this.material, CAPACITY);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);

    const matrix = new Matrix4();
    const place = new Vector3();
    const turn = new Quaternion();
    const size = new Vector3(1, 1, 1);
    this.cancel = events.on('FootStep', ({ footing, position, facing, side }) => {
      const depth = DEPTH_OF[footing];
      if (depth === undefined) return;
      place.set(position.x, position.y + LIFT, position.z);
      this.mesh.setMatrixAt(
        this.next,
        matrix.compose(place, turn.setFromAxisAngle(UP, facing), size),
      );
      this.marks.setXYZ(this.next, this.now.value, depth, side === 'left' ? -1 : 1);
      this.mesh.instanceMatrix.needsUpdate = this.marks.needsUpdate = true;
      this.next = (this.next + 1) % CAPACITY;
      this.lastSeconds = this.now.value;
    });
  }

  update(deltaSeconds: number): void {
    this.now.value += deltaSeconds;
    this.mesh.visible = this.now.value - this.lastSeconds < SECONDS;
  }

  dispose(): void {
    this.cancel();
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}

const VERTEX = /* glsl */ `
  attribute vec3 mark;
  uniform float now;
  uniform float seconds;
  varying vec2 vPlace;
  varying float vAlpha;
  void main() {
    vPlace = (uv - 0.5) * vec2(2.0 * mark.z, 2.0);
    float age = (now - mark.x) / seconds;
    vAlpha = mark.y * (1.0 - smoothstep(0.55, 1.0, age));
    gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

// Sola e salto: duas manchas ovais e escuras, com o material empurrado formando uma beira clara.
const FRAGMENT = /* glsl */ `
  varying vec2 vPlace;
  varying float vAlpha;
  float oval(vec2 center, vec2 radius) {
    return length((vPlace - center) / radius);
  }
  void main() {
    // Distância até a mais próxima: menos que 1 está dentro da marca.
    float away = min(oval(vec2(0.06, -0.28), vec2(0.62, 0.48)), oval(vec2(-0.02, 0.56), vec2(0.5, 0.24)));
    float sole = 1.0 - smoothstep(0.75, 1.0, away);
    float ridge = smoothstep(0.9, 1.08, away) * (1.0 - smoothstep(1.1, 1.4, away)) * 0.1;
    float alpha = (sole + ridge) * vAlpha;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(mix(vec3(0.05, 0.045, 0.05), vec3(0.8, 0.76, 0.72), ridge / (sole + ridge)), alpha);
  }
`;
