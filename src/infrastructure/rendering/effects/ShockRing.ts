import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  type Object3D,
  ShaderMaterial,
  Vector3,
} from 'three';
import { SHOCK_WAVE } from '@application/systems/boss/bossConfig';
import { type BossView } from '../levels/LevelView';
import { type StageContent } from '../scene/Stage';
import { type Rgb } from '../themes/WorldTheme';

const SEGMENTS = 96;
const LIFT = 0.04;

/** O anel da pancada: a crista tem a altura exata que o pulo precisa vencer. */
export class ShockRing implements StageContent {
  private readonly geometry = createRing();
  private readonly radius = { value: 0 };
  private readonly material: ShaderMaterial;
  private readonly mesh: Mesh;

  constructor(
    scene: Object3D,
    private readonly wave: BossView['wave'],
    color: Rgb,
  ) {
    this.material = new ShaderMaterial({
      uniforms: {
        radius: this.radius,
        reach: { value: SHOCK_WAVE.maxRadius },
        halfThickness: { value: SHOCK_WAVE.halfThickness },
        height: { value: SHOCK_WAVE.height },
        color: { value: new Vector3(...color) },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    });
    this.mesh = new Mesh(this.geometry, this.material);
    // Quem o estica é o shader: a caixa calculada na CPU não valeria.
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  update(_deltaSeconds: number, alpha: number): void {
    const radius = this.wave.radiusAt(alpha);
    this.mesh.visible = radius !== null;
    if (radius === null) return;
    this.radius.value = radius;
    this.mesh.position.copy(this.wave.center);
    this.mesh.position.y += LIFT;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}

/** Três fileiras por fatia: borda de dentro (-1), crista (0) e borda de fora (1). */
function createRing(): BufferGeometry {
  const places: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    const angle = (i / SEGMENTS) * Math.PI * 2;
    for (const side of [-1, 0, 1]) places.push(Math.cos(angle), side, Math.sin(angle));
    if (i === SEGMENTS) break;
    const a = i * 3;
    for (const row of [a, a + 1]) index.push(row, row + 1, row + 3, row + 1, row + 4, row + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(places, 3));
  geometry.setIndex(index);
  return geometry;
}

const VERTEX = /* glsl */ `
  uniform float radius;
  uniform float halfThickness;
  uniform float height;
  varying float vSide;
  varying float vAngle;
  void main() {
    vSide = position.y;
    vAngle = atan(position.z, position.x);
    float out_ = max(0.0, radius + position.y * halfThickness);
    vec3 place = vec3(position.x * out_, (1.0 - abs(position.y)) * height, position.z * out_);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(place, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform float radius;
  uniform float reach;
  uniform vec3 color;
  varying float vSide;
  varying float vAngle;
  void main() {
    float crest = 1.0 - abs(vSide);
    // Três ondas que nunca se alinham: a crista fica irregular como poeira, e não listrada.
    float ragged = 0.72 + 0.14 * sin(vAngle * 17.0 + radius * 2.0) +
      0.09 * sin(vAngle * 41.0 - radius * 3.1) + 0.05 * sin(vAngle * 97.0);
    float fade = 1.0 - smoothstep(0.8, 1.0, radius / reach);
    // Mais fraco que uma faísca: acima de 1, o tone mapping deixaria o vermelho rosado.
    vec3 light = color * (0.12 + crest * crest * 0.3) * ragged;
    gl_FragColor = vec4(light, smoothstep(0.0, 0.7, crest) * 0.85 * ragged * fade);
  }
`;
