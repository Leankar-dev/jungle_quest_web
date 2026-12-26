import { type PlatformPath } from '@application/systems/player/PlatformPath';
import { type SurfaceKind } from '@application/systems/world/surfaceProfiles';
import { type LevelDefinition } from '@domain/level/LevelDefinition';
import { type EntityId, type WorldId } from '@domain/shared/ids';
import { type Vec3 } from '@domain/shared/Vec3';

/** Uma fase inteira, já validada. Metros; Y para cima; o caminho costuma seguir para -Z. */
export interface LevelLayout extends LevelDefinition {
  readonly world: WorldId;
  readonly name: string;
  readonly start: { readonly position: Vec3; readonly turnDegrees: number };
  /** Abaixo de `min.y`, o jogador caiu. Fora do retângulo, só há paisagem. */
  readonly bounds: { readonly min: Vec3; readonly max: Vec3 };
  readonly terrain: Terrain;
  readonly platforms: readonly Platform[];
  readonly decoration: {
    readonly props: readonly Prop[];
    readonly scatter: readonly Scatter[];
  };
  readonly collectibles: readonly Collectible[];
  readonly enemies: readonly EnemySpawn[];
  readonly hazards: readonly Hazard[];
  readonly breakables: readonly Breakable[];
  readonly checkpoints: readonly CheckpointElement[];
  readonly exit: LevelExit | null;
  readonly boss: BossArena | null;
  readonly wind: WindSettings | null;
  readonly lava: LavaSettings | null;
  /** Tempestade de areia ou nevasca: menos visão e mais partículas no ar. */
  readonly storm: boolean;
}

/** Onde um chefe luta. Qual chefe é vem do mundo da fase. */
export interface BossArena {
  /** De onde ele sai do chão, e o centro do círculo em que anda. */
  readonly position: Vec3;
  readonly turnDegrees: number;
  readonly radius: number;
  readonly pillars: readonly PillarElement[];
}

/** Pilar que uma investida quebra. A posição é o centro da base. */
export interface PillarElement {
  readonly id: EntityId;
  readonly position: Vec3;
}

/** Rajadas em ritmo fixo: calma, 1 s de aviso e vento. */
export interface WindSettings {
  /** Para onde sopra. */
  readonly turnDegrees: number;
  /** Quanto empurra quem está no ar, em m/s. */
  readonly speed: number;
  readonly calmSeconds: number;
  readonly gustSeconds: number;
}

/** Um mar de lava sob a fase inteira. */
export interface LavaSettings {
  readonly level: number;
  readonly rise: {
    readonly to: number;
    readonly speed: number;
    readonly delaySeconds: number;
  } | null;
}

export interface Terrain {
  /** Altura do vale que se vê lá embaixo e altura dos morros em volta dele. */
  readonly valley: number;
  readonly hills: number;
  readonly seed: number;
  readonly grounds: readonly Ground[];
  readonly walls: readonly Wall[];
  readonly zones: readonly SurfaceZone[];
  readonly ramps: readonly Ramp[];
  /** Altura da água no fundo do vale. Só paisagem: quem cai já caiu antes de chegar nela. */
  readonly water: number | null;
  /** Lâminas de água rasa sobre o chão. Só se vê: pisa-se nelas como no resto. */
  readonly ponds: readonly Pond[];
}

/** A posição é o centro, na altura do chão. */
export interface Pond {
  readonly position: Vec3;
  readonly width: number;
  readonly depth: number;
}

/** Ladeira de gelo ao longo de Z, por onde se desliza. `top` e `bottom` são o meio de cada ponta. */
export interface Ramp {
  readonly id: EntityId;
  readonly top: Vec3;
  readonly bottom: Vec3;
  readonly width: number;
}

/** Bloco de terra em que se pisa. A posição é o centro da face de cima. */
export interface Ground {
  readonly id: EntityId;
  readonly position: Vec3;
  readonly width: number;
  readonly depth: number;
}

/** Trecho de um bloco de chão com outra superfície. A posição é o centro, na altura do chão. */
export interface SurfaceZone {
  readonly id: EntityId;
  readonly surface: Exclude<SurfaceKind, 'firm' | 'slope'>;
  readonly position: Vec3;
  readonly width: number;
  readonly depth: number;
}

/** Ruína que só atrapalha ou enfeita. A posição é o centro da base. */
export interface Wall {
  readonly position: Vec3;
  readonly size: Vec3;
  /** Pedra bruta, para tetos e paredões; o normal é alvenaria. */
  readonly isRock: boolean;
}

export type PlatformModel = 'platform' | 'platform_small' | 'block';

/** A posição é o centro da face de cima: a altura em que o pé pisa. */
export interface Platform {
  readonly id: EntityId;
  readonly model: PlatformModel;
  readonly position: Vec3;
  readonly size: Vec3;
  readonly path: PlatformPath | null;
  /** Treme ao ser tocada, cai e volta. */
  readonly collapses: boolean;
}

export interface Prop {
  readonly model: string;
  readonly position: Vec3;
  readonly turnDegrees: number;
  readonly scale: number;
}

/** Decoração espalhada por sorteio repetível dentro de um retângulo. */
export interface Scatter {
  readonly model: string;
  readonly on: 'ground' | 'valley';
  readonly center: { readonly x: number; readonly z: number };
  readonly width: number;
  readonly depth: number;
  /** Plantas a cada 100 m². */
  readonly density: number;
  readonly seed: number;
  readonly scale: readonly [min: number, max: number];
  /** Raio dos grupos. Zero espalha por igual. */
  readonly clump: number;
}

export interface Collectible {
  readonly id: EntityId;
  readonly kind: 'fragment' | 'key' | 'heart';
  readonly position: Vec3;
}

export interface EnemySpawn {
  readonly id: EntityId;
  readonly kind: 'crawler';
  readonly position: Vec3;
  /** Até onde passeia em volta da posição. */
  readonly patrolRadius: number;
  /** Nulo: já está na fase. Senão, sai do chão neste segundo, ou quando o chefe o invocar. */
  readonly appearsAt: number | 'summoned' | null;
}

export interface SpikesHazard {
  readonly id: EntityId;
  readonly kind: 'spikes';
  readonly position: Vec3;
}

/** Bloco que atira uma pedra a cada `intervalSeconds`. */
export interface LauncherHazard {
  readonly id: EntityId;
  readonly kind: 'launcher';
  readonly position: Vec3;
  readonly turnDegrees: number;
  readonly intervalSeconds: number;
}

/** Pende do teto. A posição é onde ela se prende, no alto. */
export interface IcicleHazard {
  readonly id: EntityId;
  readonly kind: 'icicle';
  readonly position: Vec3;
}

export type Hazard = SpikesHazard | LauncherHazard | IcicleHazard;

export interface Breakable {
  readonly id: EntityId;
  readonly kind: 'barrel';
  readonly position: Vec3;
}

export interface CheckpointElement {
  readonly id: EntityId;
  readonly position: Vec3;
  readonly turnDegrees: number;
}

export interface LevelExit {
  /** O baú termina a fase ao ser tocado; o portal precisa estar aceso. */
  readonly kind: 'portal' | 'chest';
  readonly position: Vec3;
  readonly turnDegrees: number;
}

/** Um problema na fase, com o endereço exato: `platforms[3].position[1]`. */
export interface LevelIssue {
  readonly path: string;
  readonly message: string;
}

/** Para onde o jogador volta: à frente do pilar, e não dentro dele. */
export function checkpointSpawn({ position, turnDegrees }: CheckpointElement): Vec3 {
  const turn = (turnDegrees * Math.PI) / 180;
  const distance = 1.4;
  return {
    x: position.x + Math.sin(turn) * distance,
    y: position.y,
    z: position.z + Math.cos(turn) * distance,
  };
}
