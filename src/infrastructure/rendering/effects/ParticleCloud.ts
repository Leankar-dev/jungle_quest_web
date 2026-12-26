import {
  type Blending,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  type Object3D,
  type PerspectiveCamera,
  Points,
  ShaderMaterial,
  type Texture,
} from 'three';
import { SOFT_EDGE, type SceneDepth } from '../scene/SceneDepth';
import { ParticlePool } from './ParticlePool';
import { measureInMeters } from './pointSize';

export interface CloudOptions {
  readonly map: Texture;
  readonly blending: Blending;
  readonly capacity: number;
  /** Distância em que se dissolve ao chegar em uma superfície. */
  readonly softMeters: number;
}

/** Um desenho só para todas as partículas da mesma imagem. */
export class ParticleCloud {
  readonly pool: ParticlePool;
  private readonly geometry = new BufferGeometry();
  private readonly material: ShaderMaterial;
  private readonly points: Points;
  private readonly now = { value: 0 };
  private sent = 0;

  constructor(
    scene: Object3D,
    camera: PerspectiveCamera,
    depth: SceneDepth,
    { map, blending, capacity, softMeters }: CloudOptions,
  ) {
    this.pool = new ParticlePool(capacity);
    const { origins, velocities, colors, lives, sizes } = this.pool;
    const add = (name: string, values: Float32Array, itemSize: number) =>
      this.geometry.setAttribute(
        name,
        new BufferAttribute(values, itemSize).setUsage(DynamicDrawUsage),
      );
    add('position', origins, 3);
    add('velocity', velocities, 3);
    add('tint', colors, 3);
    add('life', lives, 3);
    add('size', sizes, 2);
    this.material = new ShaderMaterial({
      uniforms: {
        ...depth.uniforms,
        map: { value: map },
        now: this.now,
        softMeters: { value: softMeters },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending,
    });
    this.points = new Points(this.geometry, this.material);
    // Quem as move é o shader: a caixa de recorte calculada na CPU não valeria.
    this.points.frustumCulled = false;
    measureInMeters(this.points, this.material, camera);
    scene.add(this.points);
  }

  update(deltaSeconds: number): void {
    const { pool } = this;
    pool.now += deltaSeconds;
    this.now.value = pool.now;
    this.points.visible = !pool.isEmpty;
    if (pool.revision === this.sent) return;
    // Só há o que enviar quando nasce alguma; o caminho delas não custa nada à CPU.
    this.sent = pool.revision;
    for (const attribute of Object.values(this.geometry.attributes)) attribute.needsUpdate = true;
  }

  dispose(): void {
    this.points.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}

const VERTEX = /* glsl */ `
  attribute vec3 velocity;
  attribute vec3 tint;
  attribute vec3 life;
  attribute vec2 size;
  uniform float now;
  uniform float pixelsPerMeter;
  varying vec4 vTint;
  varying float vViewZ;
  void main() {
    float age = now - life.x;
    float t = age / max(life.y, 0.001);
    vec3 place = position + velocity * age;
    place.y -= 0.5 * life.z * age * age;
    vec4 view = modelViewMatrix * vec4(place, 1.0);
    bool alive = t >= 0.0 && t < 1.0;
    // Apagada: fora da tela, não gasta nenhum pixel.
    gl_Position = alive ? projectionMatrix * view : vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = alive ? mix(size.x, size.y, t) * pixelsPerMeter / max(0.1, -view.z) : 0.0;
    vTint = vec4(tint, 1.0 - t);
    vViewZ = view.z;
  }
`;

const FRAGMENT = /* glsl */ `
  ${SOFT_EDGE}
  uniform sampler2D map;
  uniform float softMeters;
  varying vec4 vTint;
  varying float vViewZ;
  void main() {
    vec4 texel = texture2D(map, gl_PointCoord);
    gl_FragColor = vec4(texel.rgb * vTint.rgb, texel.a * vTint.a * softEdge(vViewZ, softMeters));
  }
`;
