import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  NormalBlending,
  type Object3D,
  type PerspectiveCamera,
  Points,
  ShaderMaterial,
  type Texture,
  Vector3,
} from 'three';
import { measureInMeters } from './pointSize';
import { type QualitySettings } from '../quality';
import { type StageContent } from '../scene/Stage';
import { SOFT_EDGE, type SceneDepth } from '../scene/SceneDepth';
import { type WeatherLayer } from '../themes/WorldTheme';

/** Vento no instante desenhado, em m/s, e quanto da rajada já chegou (0 a 1). */
export interface AirFlow {
  readonly x: number;
  readonly z: number;
  readonly strength: number;
}

export interface Air {
  readonly flow: () => AirFlow;
  /** 0 a 1: uma tempestade que chega no meio da fase. Sem ela, está sempre presente. */
  readonly presence?: (() => number) | undefined;
}

/** Caixa em volta da câmera, em metros. Quem sai por um lado volta pelo outro. */
const BOX = new Vector3(30, 16, 30);
/** Na rajada, o ar fica mais cheio. */
const GUST_OPACITY = 1.6;
/** Com "menos movimento": metade das partículas, em um terço do passo. */
const CALM = { count: 0.5, speed: 0.35 } as const;
/** Nuvens de fumaça de 5 m precisam de mais espaço para sumir que um floco. */
const SOFTNESS = 0.35;

/** Neve, poeira ou brasas. A placa de vídeo calcula cada posição; aqui só anda um deslocamento. */
export class Weather implements StageContent {
  private readonly geometry = new BufferGeometry();
  private readonly material: ShaderMaterial;
  private readonly points: Points;
  private readonly drift = new Vector3();
  private readonly time = { value: 0 };
  private readonly opacity = { value: 1 };
  private density = 1;
  private calm = false;

  constructor(
    scene: Object3D,
    private readonly layer: WeatherLayer,
    map: Texture,
    camera: PerspectiveCamera,
    depth: SceneDepth,
    private readonly air: Air,
  ) {
    const places = Float32Array.from({ length: layer.count * 3 }, () => Math.random());
    this.geometry.setAttribute('position', new BufferAttribute(places, 3));
    this.material = new ShaderMaterial({
      uniforms: {
        ...depth.uniforms,
        softMeters: { value: Math.max(0.05, layer.size * SOFTNESS) },
        map: { value: map },
        box: { value: BOX },
        drift: { value: this.drift },
        time: this.time,
        size: { value: layer.size },
        sway: { value: layer.sway },
        color: { value: new Vector3(...layer.color) },
        opacity: this.opacity,
      },
      defines: layer.tumbles ? { TUMBLES: '' } : {},
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: layer.glows ? AdditiveBlending : NormalBlending,
    });
    this.points = new Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    measureInMeters(this.points, this.material, camera);
    scene.add(this.points);
  }

  update(realSeconds: number): void {
    const deltaSeconds = realSeconds * (this.calm ? CALM.speed : 1);
    const presence = this.air.presence?.() ?? 1;
    this.points.visible = presence > 0;
    if (!this.points.visible) return;
    const { velocity, opacity, windResponse } = this.layer;
    const { x, z, strength } = this.air.flow();
    this.time.value += deltaSeconds;
    this.drift.x += (velocity[0] + x * windResponse) * deltaSeconds;
    this.drift.y += velocity[1] * deltaSeconds;
    this.drift.z += (velocity[2] + z * windResponse) * deltaSeconds;
    this.opacity.value = presence * opacity * (1 + strength * GUST_OPACITY);
  }

  applyQuality({ particles }: QualitySettings): void {
    this.density = particles;
    this.updateCount();
  }

  applyCalm(calm: boolean): void {
    this.calm = calm;
    this.updateCount();
  }

  dispose(): void {
    this.points.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }

  private updateCount(): void {
    const share = this.density * (this.calm ? CALM.count : 1);
    this.geometry.setDrawRange(0, Math.ceil(this.layer.count * share));
  }
}

const VERTEX = /* glsl */ `
  uniform vec3 box;
  uniform vec3 drift;
  uniform float time;
  uniform float size;
  uniform float sway;
  uniform float pixelsPerMeter;
  varying float vFade;
  varying float vViewZ;
  varying float vSpin;
  void main() {
    float seed = fract(position.x * 91.7 + position.z * 47.3);
    vec3 place = position * box + drift * (0.7 + seed * 0.6);
    place.x += sin(time * (0.6 + seed) + seed * 40.0) * sway;
    place.z += cos(time * (0.5 + seed) + seed * 60.0) * sway;
    vec3 around = mod(place - cameraPosition, box) - box * 0.5;
    vec4 view = viewMatrix * vec4(cameraPosition + around, 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = size * (0.5 + seed) * pixelsPerMeter / max(0.1, -view.z);
    vViewZ = view.z;
    vSpin = time * (0.8 + seed * 1.6) + seed * 40.0;
    // Some antes de encostar na câmera e antes da parede da caixa.
    vec3 edge = abs(around) / (box * 0.5);
    float wall = max(edge.x, max(edge.y, edge.z));
    vFade = smoothstep(0.6, 2.5, -view.z) * (1.0 - smoothstep(0.75, 1.0, wall));
  }
`;

const FRAGMENT = /* glsl */ `
  ${SOFT_EDGE}
  uniform sampler2D map;
  uniform float softMeters;
  varying float vViewZ;
  varying float vSpin;
  uniform vec3 color;
  uniform float opacity;
  varying float vFade;
  void main() {
    vec2 place = gl_PointCoord;
    #ifdef TUMBLES
      // Gira no plano e se estreita, como uma folha que se mostra de lado.
      vec2 centered = place - 0.5;
      float c = cos(vSpin);
      float s = sin(vSpin);
      centered = vec2(centered.x * c - centered.y * s, centered.x * s + centered.y * c);
      centered.x /= 0.25 + 0.75 * abs(cos(vSpin * 1.7));
      if (abs(centered.x) > 0.5 || abs(centered.y) > 0.5) discard;
      place = centered + 0.5;
    #endif
    vec4 texel = texture2D(map, place);
    float alpha = min(1.0, texel.a * opacity) * vFade * softEdge(vViewZ, softMeters);
    gl_FragColor = vec4(texel.rgb * color, alpha);
  }
`;
