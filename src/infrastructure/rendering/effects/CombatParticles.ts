import {
  AdditiveBlending,
  type Blending,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  NormalBlending,
  type Object3D,
  type PerspectiveCamera,
  Points,
  ShaderMaterial,
  type Texture,
} from 'three';
import { type CombatCue, type GameEventBus, type WorldCue } from '@application/events/GameEvent';
import { type Vec3 } from '@domain/shared/Vec3';
import { type AssetRequest } from '../assets/AssetLoader';
import { textureOf, type ThreeBundle } from '../assets/threeAssets';
import { type StageContent } from '../scene/Stage';
import { type WorldTheme } from '../themes/WorldTheme';
import { type Burst, ParticlePool } from './ParticlePool';

const SPARK = 'textures/particles/spark.webp';
const SMOKE = 'textures/particles/smoke.webp';
export const PARTICLE_ASSETS: readonly AssetRequest[] = [
  { path: SPARK, type: 'color' },
  { path: SMOKE, type: 'color' },
];
const CAPACITY = 128;

interface CueBursts {
  readonly spark?: Burst;
  readonly smoke?: Burst;
}

/** Valores acima de 1 passam do branco e ganham brilho no pós-processamento. */
const sparks = (count: number, color: Burst['color'], speed = 5): Burst => ({
  count,
  color,
  speed,
  lift: 1.5,
  gravity: 12,
  seconds: 0.4,
  size: [0.22, 0.05],
});
const dust = (count: number, color: Burst['color'], size = 0.9): Burst => ({
  count,
  color,
  speed: 1.4,
  lift: 0.5,
  gravity: 0,
  seconds: 0.7,
  size: [size * 0.4, size],
});

type AnyCue = CombatCue | WorldCue;

const burstsOf = ({ energy, warning }: WorldTheme): Partial<Record<AnyCue, CueBursts>> => ({
  enemy_hit: { spark: sparks(14, [3, 2.2, 1]) },
  enemy_defeated: { spark: sparks(10, energy, 3), smoke: dust(9, [0.3, 0.33, 0.26], 1.2) },
  player_hit: { spark: sparks(10, [3, 0.5, 0.35]) },
  // Altas e espalhadas: o corpo do jogador não pode esconder o aviso.
  crawler_warning: { spark: { ...sparks(14, warning.spark, 3.5), lift: 3.5, size: [0.35, 0.1] } },
  launcher_warning: { spark: sparks(5, energy, 1.5) },
  projectile_burst: {
    spark: sparks(8, energy, 3),
    smoke: dust(4, [0.3, 0.33, 0.26], 0.7),
  },
  barrel_broken: { smoke: dust(8, [0.35, 0.26, 0.17]) },
  icicle_crack: { smoke: dust(4, [0.7, 0.8, 0.9], 0.6) },
  icicle_shatter: { spark: sparks(16, [0.7, 1.3, 1.8], 4), smoke: dust(7, [0.7, 0.8, 0.9], 1.2) },
  platform_shake: { smoke: dust(6, [0.3, 0.25, 0.22], 1) },
  platform_fall: { smoke: dust(10, [0.3, 0.25, 0.22], 1.8) },
  quicksand_step: { smoke: dust(4, [0.55, 0.4, 0.26], 0.8) },
  lava_burn: { spark: sparks(22, [3.4, 1.1, 0.25], 5), smoke: dust(6, [0.12, 0.1, 0.1], 1.4) },
  boss_rise: { smoke: dust(26, [0.34, 0.29, 0.24], 3.2) },
  boss_slam: { spark: sparks(18, warning.spark, 6), smoke: dust(18, [0.36, 0.31, 0.26], 2.4) },
  boss_throw: { spark: sparks(8, energy, 3) },
  // Poucas e brancas no ricochete; muitas e da cor do núcleo quando o golpe entra.
  boss_blocked: { spark: { ...sparks(9, [2.4, 2.4, 2.6], 6), seconds: 0.25 } },
  boss_stunned: { spark: sparks(26, energy, 6) },
  boss_hit: { spark: { ...sparks(30, energy, 8), size: [0.32, 0.06] } },
  boss_death: { spark: sparks(40, energy, 9), smoke: dust(26, [0.34, 0.31, 0.28], 3.4) },
  stone_burst: { spark: sparks(12, energy, 5), smoke: dust(8, [0.32, 0.29, 0.26], 1.6) },
  stone_returned: { spark: sparks(24, [3, 2.6, 1.6], 7) },
  pillar_broken: { smoke: dust(24, [0.52, 0.42, 0.32], 3) },
  pillar_rise: { smoke: dust(14, [0.52, 0.42, 0.32], 2.2) },
  chest_open: { spark: { ...sparks(36, [3.2, 2, 0.5], 3), lift: 5, seconds: 0.9 } },
  portal_open: { spark: sparks(30, energy, 6) },
  crawler_emerge: { smoke: dust(12, [0.5, 0.42, 0.34], 1.6) },
});

/** Escuta o combate e solta partículas. O combate não sabe que elas existem. */
export class CombatParticles implements StageContent {
  private readonly spark: ParticleCloud;
  private readonly smoke: ParticleCloud;
  private readonly cancels: readonly (() => void)[];

  constructor(
    scene: Object3D,
    bundle: ThreeBundle,
    camera: PerspectiveCamera,
    events: GameEventBus,
    theme: WorldTheme,
  ) {
    this.spark = new ParticleCloud(scene, textureOf(bundle, SPARK), camera, AdditiveBlending);
    this.smoke = new ParticleCloud(scene, textureOf(bundle, SMOKE), camera, NormalBlending);
    const table = burstsOf(theme);
    const react = ({ cue, position }: { readonly cue: AnyCue; readonly position: Vec3 }) => {
      const bursts = table[cue];
      if (bursts?.spark) this.spark.pool.emit(bursts.spark, position);
      if (bursts?.smoke) this.smoke.pool.emit(bursts.smoke, position);
    };
    this.cancels = [events.on('CombatCue', react), events.on('WorldCue', react)];
  }

  update(deltaSeconds: number): void {
    this.spark.update(deltaSeconds);
    this.smoke.update(deltaSeconds);
  }

  dispose(): void {
    for (const cancel of this.cancels) cancel();
    this.spark.dispose();
    this.smoke.dispose();
  }
}

/** Um desenho só para todas as partículas da mesma imagem. */
class ParticleCloud {
  readonly pool = new ParticlePool(CAPACITY);
  private readonly geometry = new BufferGeometry();
  private readonly material: ShaderMaterial;
  private readonly points: Points;
  private readonly pixelsPerMeter = { value: 1 };

  constructor(
    scene: Object3D,
    map: Texture,
    private readonly camera: PerspectiveCamera,
    blending: Blending,
  ) {
    const { positions, colors, sizes } = this.pool;
    this.geometry.setAttribute('position', dynamic(positions, 3));
    this.geometry.setAttribute('tint', dynamic(colors, 4));
    this.geometry.setAttribute('size', dynamic(sizes, 1));
    this.material = new ShaderMaterial({
      uniforms: { map: { value: map }, pixelsPerMeter: this.pixelsPerMeter },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending,
    });
    this.points = new Points(this.geometry, this.material);
    // As posições mudam sempre: a caixa de recorte do início não valeria.
    this.points.frustumCulled = false;
    this.points.onBeforeRender = (renderer) => {
      const target = renderer.getRenderTarget();
      const height = target ? target.height : renderer.domElement.height;
      const next = (height / 2) * this.camera.projectionMatrix.elements[5];
      if (this.pixelsPerMeter.value === next) return;
      this.pixelsPerMeter.value = next;
      this.material.uniformsNeedUpdate = true;
    };
    scene.add(this.points);
  }

  update(deltaSeconds: number): void {
    this.points.visible = this.pool.activeCount > 0;
    if (!this.points.visible) return;
    this.pool.update(deltaSeconds);
    for (const name of ['position', 'tint', 'size']) {
      this.geometry.getAttribute(name).needsUpdate = true;
    }
  }

  dispose(): void {
    this.points.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}

const dynamic = (values: Float32Array, itemSize: number): BufferAttribute =>
  new BufferAttribute(values, itemSize).setUsage(DynamicDrawUsage);

const VERTEX = /* glsl */ `
  attribute vec4 tint;
  attribute float size;
  uniform float pixelsPerMeter;
  varying vec4 vTint;
  void main() {
    vTint = tint;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * view;
    // Longe, a partícula ocupa menos pontos da tela.
    gl_PointSize = size * pixelsPerMeter / max(0.1, -view.z);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D map;
  varying vec4 vTint;
  void main() {
    vec4 texel = texture2D(map, gl_PointCoord);
    gl_FragColor = vec4(texel.rgb * vTint.rgb, texel.a * vTint.a);
  }
`;
