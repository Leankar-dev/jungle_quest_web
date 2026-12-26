import {
  BufferAttribute,
  BufferGeometry,
  type Color,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  type Object3D,
  type Scene,
  SphereGeometry,
} from 'three';
import { AXE, CRAWLER, PROJECTILE, toRadians } from '@application/systems/combat/combatConfig';
import { type CrawlerState } from '@application/systems/combat/CrawlerBrain';
import {
  axeArea,
  crawlerBody,
  type HitSphere,
  lungeArea,
} from '@application/systems/combat/hitAreas';
import { type LevelView } from '../levels/LevelView';
import { createSign } from '../scene/createSign';
import { type StageContent } from '../scene/Stage';

export interface CombatDebugSource {
  readonly isOn: () => boolean;
  /** Pares de pontos com o contorno dos colisores. */
  readonly colliderLines: () => Float32Array;
  readonly attackSeconds: () => number | null;
}

const COLORS = {
  collider: '#4aa3ff',
  body: '#ffd34a',
  idle: '#8a8a8a',
  active: '#ff2a2a',
  vision: '#5dff7a',
  alert: '#ff8a1f',
} as const;
const VISION_SEGMENTS = 12;

/** Vista de raio X do combate (F3). Só existe em desenvolvimento. */
export class CombatDebugView implements StageContent {
  private readonly root = new Group();
  private readonly colliders: LineSegments<BufferGeometry, LineBasicMaterial>;
  private readonly sphere = new EdgesGeometry(new SphereGeometry(1, 12, 8), 1);
  private readonly wedge = visionWedge();
  private readonly axe: LineSegments<BufferGeometry, LineBasicMaterial>;
  private readonly enemies: readonly EnemyMarks[];
  private readonly projectiles: readonly LineSegments<BufferGeometry, LineBasicMaterial>[];
  private readonly signs = new Map<string, ReturnType<typeof createSign>>();

  constructor(
    scene: Scene,
    private readonly view: LevelView,
    private readonly source: CombatDebugSource,
  ) {
    this.colliders = this.lines(new BufferGeometry(), COLORS.collider);
    this.axe = this.lines(this.sphere, COLORS.idle);
    this.enemies = view.combat.crawlers.map(() => ({
      body: this.lines(this.sphere, COLORS.body),
      lunge: this.lines(this.sphere, COLORS.idle),
      vision: this.lines(this.wedge, COLORS.vision),
      label: new Group(),
    }));
    for (const { label } of this.enemies) this.root.add(label);
    this.projectiles = view.combat.projectiles.items.map(() =>
      this.lines(this.sphere, COLORS.active),
    );
    this.root.visible = false;
    scene.add(this.root);
  }

  update(_deltaSeconds: number, alpha: number): void {
    this.root.visible = this.source.isOn();
    if (!this.root.visible) return;

    const { geometry } = this.colliders;
    geometry.dispose();
    geometry.setAttribute('position', new BufferAttribute(this.source.colliderLines(), 3));

    const { position, facing } = this.view.player.frameAt(alpha);
    place(this.axe, axeArea(position, facing));
    const seconds = this.source.attackSeconds();
    const cutting = seconds !== null && seconds >= AXE.activeFrom && seconds <= AXE.activeTo;
    this.axe.material.color.set(cutting ? COLORS.active : COLORS.idle);

    this.view.combat.crawlers.forEach((crawler, i) => {
      const marks = this.enemies[i];
      if (!marks) return;
      const frame = crawler.frameAt(alpha);
      const alive = frame.state !== 'dead';
      for (const mark of [marks.body, marks.lunge, marks.vision]) mark.visible = alive;
      place(marks.body, crawlerBody(frame.position));
      place(marks.lunge, lungeArea(frame.position, frame.facing));
      const striking = frame.state === 'lunge' && frame.secondsInState >= CRAWLER.strikeSeconds;
      marks.lunge.material.color.set(striking ? COLORS.active : COLORS.idle);
      const { x, y, z } = frame.position;
      marks.vision.position.set(x, y + 0.5, z);
      marks.vision.rotation.y = frame.facing;
      marks.vision.material.color.set(frame.state === 'patrol' ? COLORS.vision : COLORS.alert);
      marks.label.position.set(x, y + 1.5, z);
      this.showLabel(marks.label, i, frame.state);
    });

    this.view.combat.projectiles.items.forEach((projectile, i) => {
      const mark = this.projectiles[i];
      if (!mark) return;
      mark.visible = projectile.active;
      place(mark, { center: projectile.position, radius: PROJECTILE.radius });
    });
  }

  dispose(): void {
    this.root.removeFromParent();
    this.colliders.geometry.dispose();
    this.sphere.dispose();
    this.wedge.dispose();
    this.root.traverse((object) => {
      if (object instanceof LineSegments) (object.material as LineBasicMaterial).dispose();
    });
    for (const sign of this.signs.values()) sign.dispose();
  }

  private lines(
    geometry: BufferGeometry,
    color: string,
  ): LineSegments<BufferGeometry, LineBasicMaterial> {
    // Sem teste de profundidade: a linha aparece mesmo atrás de uma parede.
    const material = new LineBasicMaterial({ color, depthTest: false, fog: false });
    const segments = new LineSegments(geometry, material);
    segments.frustumCulled = false;
    segments.renderOrder = 10;
    this.root.add(segments);
    return segments;
  }

  /** Uma placa por inimigo e estado, criada na primeira vez e guardada. */
  private showLabel(label: Object3D, index: number, state: CrawlerState): void {
    const key = `${String(index)}:${state}`;
    let sign = this.signs.get(key);
    if (!sign) {
      sign = createSign(state);
      this.signs.set(key, sign);
      label.add(sign.sprite);
    }
    for (const child of label.children) child.visible = child === sign.sprite;
  }
}

interface EnemyMarks {
  readonly body: LineSegments<BufferGeometry, LineBasicMaterial>;
  readonly lunge: LineSegments<BufferGeometry, LineBasicMaterial>;
  readonly vision: LineSegments<BufferGeometry, LineBasicMaterial>;
  readonly label: Group;
}

function place(mark: Object3D & { material: { color: Color } }, { center, radius }: HitSphere) {
  mark.position.copy(center);
  mark.scale.setScalar(radius);
}

/** Fatia de pizza: até onde e em que ângulo o rastejante enxerga. */
function visionWedge(): BufferGeometry {
  const half = toRadians(CRAWLER.fieldOfViewDegrees) / 2;
  const edge = (i: number): number[] => {
    const angle = -half + (i / VISION_SEGMENTS) * half * 2;
    return [Math.sin(angle) * CRAWLER.sightDistance, 0, Math.cos(angle) * CRAWLER.sightDistance];
  };
  const points = [[0, 0, 0], edge(0), [0, 0, 0], edge(VISION_SEGMENTS)];
  for (let i = 0; i < VISION_SEGMENTS; i++) points.push(edge(i), edge(i + 1));
  return new BufferGeometry().setAttribute(
    'position',
    new BufferAttribute(new Float32Array(points.flat()), 3),
  );
}
