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
import { type QualitySettings } from '../quality';
import { type StageContent } from '../scene/Stage';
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

/** Neve, poeira ou brasas. A placa de vídeo calcula cada posição; aqui só anda um deslocamento. */
export class Weather implements StageContent {
  private readonly geometry = new BufferGeometry();
  private readonly material: ShaderMaterial;
  private readonly points: Points;
  private readonly drift = new Vector3();
  private readonly time = { value: 0 };
  private readonly opacity = { value: 1 };
  private readonly pixelsPerMeter = { value: 1 };

  constructor(
    scene: Object3D,
    private readonly layer: WeatherLayer,
    map: Texture,
    camera: PerspectiveCamera,
    private readonly air: Air,
  ) {
    const places = Float32Array.from({ length: layer.count * 3 }, () => Math.random());
    this.geometry.setAttribute('position', new BufferAttribute(places, 3));
    this.material = new ShaderMaterial({
      uniforms: {
        map: { value: map },
        box: { value: BOX },
        drift: { value: this.drift },
        time: this.time,
        size: { value: layer.size },
        sway: { value: layer.sway },
        color: { value: new Vector3(...layer.color) },
        opacity: this.opacity,
        pixelsPerMeter: this.pixelsPerMeter,
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: layer.glows ? AdditiveBlending : NormalBlending,
    });
    this.points = new Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.onBeforeRender = (renderer) => {
      const height = renderer.getRenderTarget()?.height ?? renderer.domElement.height;
      this.pixelsPerMeter.value = (height / 2) * camera.projectionMatrix.elements[5];
      this.material.uniformsNeedUpdate = true;
    };
    scene.add(this.points);
  }

  update(deltaSeconds: number): void {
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

  applyQuality({ vegetationDensity }: QualitySettings): void {
    this.geometry.setDrawRange(0, Math.ceil(this.layer.count * vegetationDensity));
  }

  dispose(): void {
    this.points.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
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
  void main() {
    float seed = fract(position.x * 91.7 + position.z * 47.3);
    vec3 place = position * box + drift * (0.7 + seed * 0.6);
    place.x += sin(time * (0.6 + seed) + seed * 40.0) * sway;
    place.z += cos(time * (0.5 + seed) + seed * 60.0) * sway;
    vec3 around = mod(place - cameraPosition, box) - box * 0.5;
    vec4 view = viewMatrix * vec4(cameraPosition + around, 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = size * (0.5 + seed) * pixelsPerMeter / max(0.1, -view.z);
    // Some antes de encostar na câmera e antes da parede da caixa.
    vec3 edge = abs(around) / (box * 0.5);
    float wall = max(edge.x, max(edge.y, edge.z));
    vFade = smoothstep(0.6, 2.5, -view.z) * (1.0 - smoothstep(0.75, 1.0, wall));
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 color;
  uniform float opacity;
  varying float vFade;
  void main() {
    vec4 texel = texture2D(map, gl_PointCoord);
    gl_FragColor = vec4(texel.rgb * color, min(1.0, texel.a * opacity) * vFade);
  }
`;
