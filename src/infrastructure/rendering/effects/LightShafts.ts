import {
  AdditiveBlending,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Float32BufferAttribute,
  Mesh,
  type Object3D,
  ShaderMaterial,
  type Texture,
  Vector3,
} from 'three';
import { type Surface } from '@application/levels/surfaces';
import { SeededRandom } from '@infrastructure/system/SeededRandom';
import { type QualitySettings } from '../quality';
import { SOFT_EDGE, type SceneDepth } from '../scene/SceneDepth';
import { type StageContent } from '../scene/Stage';
import { type ShaftSettings } from '../themes/WorldTheme';

const LENGTH = 15;
const WIDTH = { min: 0.7, max: 2.2 } as const;

export interface ShaftOptions {
  readonly settings: ShaftSettings;
  readonly grounds: readonly Surface[];
  readonly sunDirection: Vector3;
  readonly noise: Texture;
  readonly depth: SceneDepth;
  readonly seed: number;
}

/**
 * Raios de luz entre as folhas. Cada um é um plano que desce na direção do sol e gira em torno dela
 * para encarar a câmera; o gradiente faz as bordas sumirem. Luz volumétrica de verdade custaria um
 * cálculo por pixel da tela inteira.
 */
export class LightShafts implements StageContent {
  private readonly geometry = new InstancedBufferGeometry();
  private readonly time = { value: 0 };
  private readonly material: ShaderMaterial;
  private readonly mesh: Mesh;
  private readonly total: number;

  constructor(scene: Object3D, options: ShaftOptions) {
    const { settings, grounds, sunDirection, noise, depth, seed } = options;
    const places = shaftPlaces(grounds, settings.per100m2, new SeededRandom(seed));
    this.total = places.length / 4;
    this.geometry.setAttribute(
      'position',
      new Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3),
    );
    this.geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.geometry.setAttribute('place', new InstancedBufferAttribute(Float32Array.from(places), 4));
    this.geometry.instanceCount = this.total;
    this.material = new ShaderMaterial({
      uniforms: {
        ...depth.uniforms,
        noiseMap: { value: noise },
        time: this.time,
        axis: { value: sunDirection.clone() },
        reach: { value: LENGTH },
        color: { value: new Vector3(...settings.color) },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
    });
    this.mesh = new Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  update(deltaSeconds: number): void {
    this.time.value += deltaSeconds;
  }

  applyQuality({ lightShafts }: QualitySettings): void {
    this.geometry.instanceCount = Math.ceil(this.total * lightShafts);
    this.mesh.visible = this.geometry.instanceCount > 0;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}

/** Base (x, y, z) e largura de cada raio. */
function shaftPlaces(
  grounds: readonly Surface[],
  per100m2: number,
  random: SeededRandom,
): number[] {
  const between = (min: number, max: number) => min + random.next() * (max - min);
  const places = grounds.flatMap(({ x, y, z, width, depth }) =>
    Array.from({ length: Math.round((width * depth * per100m2) / 100) }, () => [
      x + (random.next() - 0.5) * width,
      y - 0.5,
      z + (random.next() - 0.5) * depth,
      between(WIDTH.min, WIDTH.max),
    ]),
  );
  // Embaralhados: na qualidade média, metade deles ainda cobre a fase inteira.
  const keyed = places.map((place) => ({ place, key: random.next() }));
  return keyed.sort((a, b) => a.key - b.key).flatMap(({ place }) => place);
}

const VERTEX = /* glsl */ `
  attribute vec4 place;
  uniform vec3 axis;
  uniform float reach;
  varying vec2 vPlace;
  varying float vViewZ;
  varying float vSeed;
  void main() {
    vec3 middle = place.xyz + axis * position.y * reach;
    vec3 side = normalize(cross(axis, cameraPosition - middle));
    vec4 view = viewMatrix * vec4(middle + side * position.x * place.w, 1.0);
    vPlace = vec2(position.x * 2.0, position.y);
    vViewZ = view.z;
    vSeed = fract(place.x * 0.37 + place.z * 0.73);
    gl_Position = projectionMatrix * view;
  }
`;

const FRAGMENT = /* glsl */ `
  ${SOFT_EDGE}
  uniform sampler2D noiseMap;
  uniform float time;
  uniform vec3 color;
  varying vec2 vPlace;
  varying float vViewZ;
  varying float vSeed;
  void main() {
    float across = 1.0 - vPlace.x * vPlace.x;
    float along = smoothstep(0.0, 0.18, vPlace.y) * (1.0 - smoothstep(0.45, 1.0, vPlace.y));
    // Folhas que se mexem lá em cima: o raio respira devagar.
    float leaves = texture2D(noiseMap, vec2(vPlace.x * 0.18 + vSeed, time * 0.02 + vSeed)).r;
    float light = across * across * along * smoothstep(0.25, 0.75, leaves);
    // Perto demais, o plano se denunciaria; longe demais, a névoa já o cobriu.
    light *= smoothstep(2.5, 7.0, -vViewZ) * (1.0 - smoothstep(32.0, 55.0, -vViewZ));
    if (light < 0.004) discard;
    gl_FragColor = vec4(color * light * softEdge(vViewZ, 1.2), 1.0);
  }
`;
