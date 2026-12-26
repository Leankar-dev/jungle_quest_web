import {
  AdditiveBlending,
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  type Object3D,
  PointLight,
  ShaderMaterial,
  type Texture,
  type Vector3,
} from 'three';
import { type QualitySettings } from '../quality';
import { SOFT_EDGE, type SceneDepth } from '../scene/SceneDepth';
import { type StageContent } from '../scene/Stage';
import { flicker } from './flicker';

export interface FirePlace {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Escala da fogueira. */
  readonly scale: number;
}

/** Largura e altura da chama, em metros, na escala 1. */
const FLAME = { width: 1, height: 1.15, base: 0.04 } as const;
const LIGHT = { color: 0xff7a2a, intensity: 8, reach: 11, height: 1.5 } as const;

/**
 * As chamas são um só desenho, e a luz é uma só, na fogueira mais próxima. Cada luz
 * pesa em todos os pixels da tela, mesmo nos que ela não alcança.
 */
export class Fires implements StageContent {
  private readonly geometry = new InstancedBufferGeometry();
  private readonly time = { value: 0 };
  private readonly material: ShaderMaterial;
  private readonly flames: Mesh;
  private readonly light = new PointLight(LIGHT.color, 0, LIGHT.reach);
  private calm = false;

  constructor(
    scene: Object3D,
    private readonly fires: readonly FirePlace[],
    noise: Texture,
    depth: SceneDepth,
    /** Por onde anda o jogador. */
    private readonly focus: Vector3,
  ) {
    this.geometry.setAttribute(
      'position',
      new Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3),
    );
    this.geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const places = fires.flatMap(({ x, y, z, scale }) => [x, y + FLAME.base * scale, z, scale]);
    this.geometry.setAttribute('fire', new InstancedBufferAttribute(Float32Array.from(places), 4));
    this.geometry.instanceCount = fires.length;
    this.material = new ShaderMaterial({
      uniforms: { ...depth.uniforms, noiseMap: { value: noise }, time: this.time },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
    });
    this.flames = new Mesh(this.geometry, this.material);
    this.flames.frustumCulled = false;
    scene.add(this.flames, this.light);
  }

  update(deltaSeconds: number): void {
    this.time.value += deltaSeconds;
    let nearest: FirePlace | null = null;
    let best = Infinity;
    for (const fire of this.fires) {
      const distance = Math.hypot(fire.x - this.focus.x, fire.z - this.focus.z);
      if (distance >= best) continue;
      best = distance;
      nearest = fire;
    }
    if (!nearest) return;
    this.light.position.set(nearest.x, nearest.y + LIGHT.height * nearest.scale, nearest.z);
    // Longe de todas, apaga aos poucos: a troca de fogueira nunca é vista.
    const presence = 1 - Math.min(1, Math.max(0, (best - 14) / 6));
    const wave = this.calm ? 1 : flicker(this.time.value);
    this.light.intensity = LIGHT.intensity * presence * wave;
  }

  applyQuality({ pointLights }: QualitySettings): void {
    this.light.visible = pointLights;
  }

  applyCalm(calm: boolean): void {
    this.calm = calm;
  }

  dispose(): void {
    this.flames.removeFromParent();
    this.light.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}

const VERTEX = /* glsl */ `
  attribute vec4 fire;
  uniform float time;
  varying vec2 vPlace;
  varying float vSeed;
  varying float vViewZ;
  void main() {
    // Gira só em torno da vertical: de cima, a chama não se deita.
    vec2 toEye = normalize(cameraPosition.xz - fire.xz);
    vec3 side = vec3(toEye.y, 0.0, -toEye.x);
    vec3 place = fire.xyz + fire.w * (
      side * position.x * ${(FLAME.width / 2).toFixed(2)} + vec3(0.0, position.y * ${FLAME.height.toFixed(2)}, 0.0)
    );
    vec4 view = viewMatrix * vec4(place, 1.0);
    vPlace = position.xy;
    vSeed = fract(fire.x * 0.31 + fire.z * 0.17);
    vViewZ = view.z;
    gl_Position = projectionMatrix * view;
  }
`;

// Ruído que sobe empurra a chama para os lados e corta a ponta; o resto é um triângulo.
const FRAGMENT = /* glsl */ `
  ${SOFT_EDGE}
  uniform sampler2D noiseMap;
  uniform float time;
  varying vec2 vPlace;
  varying float vSeed;
  varying float vViewZ;
  void main() {
    float up = vPlace.y;
    float slow = texture2D(noiseMap, vec2(vPlace.x * 0.12 + vSeed, up * 0.22 - time * 0.42)).r - 0.5;
    float fast = texture2D(noiseMap, vec2(vPlace.x * 0.3 - vSeed, up * 0.45 - time * 0.8)).r - 0.5;
    float across = abs(vPlace.x + (slow * 1.5 + fast * 0.7) * up);
    float reach = 0.72 * pow(max(0.0, 1.0 - up * (1.05 + fast * 1.4)), 0.75);
    float body = (1.0 - smoothstep(reach * 0.35, reach + 0.02, across)) * smoothstep(0.0, 0.1, up);
    float heat = body * (1.0 - up * 0.8);
    if (body < 0.01) discard;
    vec3 color = mix(vec3(0.75, 0.05, 0.004), vec3(1.5, 0.62, 0.07), smoothstep(0.25, 0.85, heat));
    gl_FragColor = vec4(color * body * softEdge(vViewZ, 0.12), 1.0);
  }
`;
