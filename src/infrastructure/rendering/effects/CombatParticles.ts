import { AdditiveBlending, NormalBlending, type Object3D, type PerspectiveCamera } from 'three';
import { type CombatCue, type GameEventBus, type WorldCue } from '@application/events/GameEvent';
import { type LevelLayout } from '@application/levels/LevelLayout';
import { footingOf } from '@application/levels/footing';
import { type EntityId } from '@domain/shared/ids';
import { type Vec3 } from '@domain/shared/Vec3';
import { type AssetRequest } from '../assets/AssetLoader';
import { textureOf, type ThreeBundle } from '../assets/threeAssets';
import { type QualitySettings } from '../quality';
import { type SceneDepth } from '../scene/SceneDepth';
import { type StageContent } from '../scene/Stage';
import { type WorldTheme } from '../themes/WorldTheme';
import { burstsOf, collectGlow, DUSTY_SPEED, GOLD, landDust, ROSE, stepDust } from './bursts';
import { ParticleCloud } from './ParticleCloud';

const SPARK = 'textures/particles/spark.webp';
const SMOKE = 'textures/particles/smoke.webp';
export const PARTICLE_ASSETS: readonly AssetRequest[] = [
  { path: SPARK, type: 'color' },
  { path: SMOKE, type: 'color' },
];
const CAPACITY = 192;

export interface ActionScene {
  readonly scene: Object3D;
  readonly bundle: ThreeBundle;
  readonly camera: PerspectiveCamera;
  readonly depth: SceneDepth;
  readonly theme: WorldTheme;
  readonly layout: LevelLayout;
}

type AnyCue = CombatCue | WorldCue;

/** Escuta o jogo e solta partículas. O jogo não sabe que elas existem. */
export class CombatParticles implements StageContent {
  private readonly spark: ParticleCloud;
  private readonly smoke: ParticleCloud;
  private readonly cancels: readonly (() => void)[];

  constructor(
    { scene, bundle, camera, depth, theme, layout }: ActionScene,
    events: GameEventBus,
    playerPosition: () => Vec3,
  ) {
    const cloud = (path: string, blending: typeof AdditiveBlending | typeof NormalBlending) =>
      new ParticleCloud(scene, camera, depth, {
        map: textureOf(bundle, path),
        blending,
        capacity: CAPACITY,
        softMeters: blending === AdditiveBlending ? 0.12 : 0.45,
      });
    this.spark = cloud(SPARK, AdditiveBlending);
    this.smoke = cloud(SMOKE, NormalBlending);
    const table = burstsOf(theme);
    const react = ({ cue, position }: { readonly cue: AnyCue; readonly position: Vec3 }) => {
      const bursts = table[cue];
      if (bursts?.spark) this.spark.pool.emit(bursts.spark, position);
      if (bursts?.smoke) this.smoke.pool.emit(bursts.smoke, position);
    };
    const footingAt = footingOf(layout);
    const places = new Map(layout.collectibles.map(({ id, position }) => [id, position]));
    const glow = ({ id }: { readonly id: EntityId }) => {
      const place = places.get(id);
      if (place) this.spark.pool.emit(collectGlow(GOLD), place);
    };
    this.cancels = [
      events.on('CombatCue', react),
      events.on('WorldCue', react),
      events.on('FragmentCollected', glow),
      events.on('KeyCollected', glow),
      events.on('PlayerHealed', () => {
        const { x, y, z } = playerPosition();
        this.spark.pool.emit(collectGlow(ROSE), { x, y: y + 1, z });
      }),
      events.on('FootStep', ({ footing, position, speed }) => {
        if (speed >= DUSTY_SPEED) this.smoke.pool.emit(stepDust(footing), raised(position));
      }),
      events.on('MoveCue', ({ cue, position }) => {
        if (cue === 'land') this.smoke.pool.emit(landDust(footingAt(position)), raised(position));
      }),
    ];
  }

  update(deltaSeconds: number): void {
    this.spark.update(deltaSeconds);
    this.smoke.update(deltaSeconds);
  }

  applyQuality({ particles }: QualitySettings): void {
    this.spark.pool.density = this.smoke.pool.density = particles;
  }

  dispose(): void {
    for (const cancel of this.cancels) cancel();
    this.spark.dispose();
    this.smoke.dispose();
  }
}

/** A poeira nasce um pouco acima da sola, e não metade enterrada. */
const raised = ({ x, y, z }: Vec3): Vec3 => ({ x, y: y + 0.12, z });
