import { type SolidBox } from '@infrastructure/physics/RapierPhysics';
import { type PlatformPath } from '@application/systems/player/PlatformPath';
import { vec3, type Vec3 } from '@domain/shared/Vec3';

export interface TrackSign {
  readonly text: string;
  readonly position: Vec3;
}

const DEGREES = Math.PI / 180;

/** Bloco apoiado no chão. `z` é a face mais perto do início; a pista segue para -Z. */
const block = (x: number, z: number, width: number, height: number, length: number): SolidBox => ({
  size: vec3(width, height, length),
  position: vec3(x, height / 2, z - length / 2),
});

/** Prancha cuja face de cima vai do chão, em `z`, até a altura pedida. */
function ramp(x: number, z: number, angleDegrees: number, height: number): SolidBox {
  const angle = angleDegrees * DEGREES;
  const thickness = 0.4;
  const length = height / Math.sin(angle);
  const [alongZ, alongY] = [(Math.cos(angle) * length) / 2, height / 2];
  return {
    size: vec3(3, thickness, length),
    position: vec3(
      x,
      alongY - (Math.cos(angle) * thickness) / 2,
      z - alongZ - (Math.sin(angle) * thickness) / 2,
    ),
    tilt: angle,
  };
}

export const SPAWN = vec3(0, 0, 8);
/** Onde cada raia começa, em X. */
export const LANE = {
  ramp30: -15,
  ramp50: -10,
  gaps: -4,
  climbs: 3,
  platform: 9,
  wall: 15,
} as const;

const STAIR = { count: 6, height: 0.3, depth: 0.5 } as const;
export const DECK_HEIGHT = STAIR.count * STAIR.height;
const DECK_START = -STAIR.count * STAIR.depth;
/** Bordas dos blocos da raia de vãos, para os testes saberem onde pular. */
export const GAPS = [
  { edge: DECK_START - 5, width: 2.6 },
  { edge: DECK_START - 5 - 2.6 - 6, width: 4 },
] as const;
export const CLIMBS = [1.3, 1.7] as const;
export const CLIMB_STARTS = [0, -8] as const;
export const RAMP_HEIGHT = 2.5;

export const FLOOR: SolidBox = { size: vec3(60, 1, 60), position: vec3(0, -0.5, -8) };

const [firstGap, secondGap] = GAPS;
export const TRACK_BOXES: readonly SolidBox[] = [
  ramp(LANE.ramp30, 0, 30, RAMP_HEIGHT),
  block(LANE.ramp30, -RAMP_HEIGHT / Math.tan(30 * DEGREES), 3, RAMP_HEIGHT, 4),
  ramp(LANE.ramp50, 0, 50, RAMP_HEIGHT),
  block(LANE.ramp50, -RAMP_HEIGHT / Math.tan(50 * DEGREES), 3, RAMP_HEIGHT, 4),

  ...Array.from({ length: STAIR.count }, (_, i) =>
    block(LANE.gaps, -i * STAIR.depth, 3, (i + 1) * STAIR.height, STAIR.depth),
  ),
  block(LANE.gaps, DECK_START, 3, DECK_HEIGHT, 5),
  block(LANE.gaps, firstGap.edge - firstGap.width, 3, DECK_HEIGHT, 6),
  block(LANE.gaps, secondGap.edge - secondGap.width, 3, DECK_HEIGHT, 5),

  block(LANE.climbs, CLIMB_STARTS[0], 3, CLIMBS[0], 4),
  block(LANE.climbs, CLIMB_STARTS[1], 3, CLIMBS[1], 4),

  block(LANE.platform, 0, 3, 0.9, 3),
  block(LANE.platform, -11, 3, 0.9, 3),

  // Canto alto, para conferir a câmera.
  block(LANE.wall, -2, 7, 5, 0.6),
  block(LANE.wall + 3.2, 4, 0.6, 5, 6),
];

export const PLATFORM_SIZE = vec3(2.6, 0.4, 2.6);
export const PLATFORM_PATH: PlatformPath = {
  from: vec3(LANE.platform, 0.7, -4.5),
  to: vec3(LANE.platform, 0.7, -9.5),
  periodSeconds: 6,
};

export const STARS: readonly Vec3[] = [
  vec3(LANE.gaps, DECK_HEIGHT + 1.2, firstGap.edge - firstGap.width / 2),
  vec3(LANE.climbs, CLIMBS[0] + 1, -2),
  vec3(LANE.platform, 2, -7),
];
export const SPIKES = vec3(LANE.wall, 0, 5);

/** Os textos descrevem medidas, então ficam junto delas. */
export const signs = (texts: {
  readonly ramp: string;
  readonly gap: string;
  readonly climb: string;
  readonly platform: string;
  readonly camera: string;
}): readonly TrackSign[] => {
  const meters = (value: number) =>
    `${value.toLocaleString('pt-BR', { minimumFractionDigits: 1 })} m`;
  return [
    { text: `${texts.ramp} 30°`, position: vec3(LANE.ramp30, 3.6, -5) },
    { text: `${texts.ramp} 50°`, position: vec3(LANE.ramp50, 3.6, -3) },
    ...GAPS.map(({ edge, width }) => ({
      text: `${texts.gap} ${meters(width)}`,
      position: vec3(LANE.gaps, DECK_HEIGHT + 2.6, edge - width / 2),
    })),
    ...CLIMBS.map((height, i) => ({
      text: `${texts.climb} ${meters(height)}`,
      position: vec3(LANE.climbs, height + 2.3, (CLIMB_STARTS[i] ?? 0) - 2),
    })),
    { text: texts.platform, position: vec3(LANE.platform, 3.4, -7) },
    { text: texts.camera, position: vec3(LANE.wall, 4, -1.5) },
  ];
};
