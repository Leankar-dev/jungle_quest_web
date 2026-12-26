import { type LevelLayout, type Scatter } from '@application/levels/LevelLayout';
import { covers, groundSurface, type Surface, zoneSurface } from '@application/levels/surfaces';
import { SeededRandom } from '@infrastructure/system/SeededRandom';
import { DECORATION, type DecorationModel } from './decorationCatalog';
import { valleyHeight } from './valleyHeight';

export interface Placement {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Giro em torno de Y, em radianos. */
  readonly turn: number;
  readonly scale: number;
}

export interface PlacedDecoration extends Placement {
  readonly model: DecorationModel;
  readonly variant: number;
}

const TRIES_PER_PLANT = 12;
const PLANTS_PER_CLUMP = 7;
/** Longe da borda, para a folhagem não flutuar no vazio. */
const EDGE_MARGIN = 0.4;
/** O vale começa a esta distância da parede dos blocos de chão. */
const CLIFF_CLEARANCE = 1.5;
const CLEARANCE = 1.2;
/** Árvores e pedras barram o caminho: precisam de mais espaço em volta do que importa. */
const SOLID_CLEARANCE = 2.6;

/**
 * Decide onde fica cada planta e pedra. A física e o desenho chamam esta mesma função; como o
 * sorteio tem semente, o colisor fica sempre onde a árvore aparece.
 */
export function placeDecoration(layout: LevelLayout): readonly PlacedDecoration[] {
  const heightAt = valleyHeight(layout);
  const grounds = layout.terrain.grounds.map(groundSurface);
  const zones = layout.terrain.zones.map(zoneSurface);
  const important = importantPlaces(layout);

  const props = layout.decoration.props.map(({ model, position, turnDegrees, scale }, i) => {
    const entry = modelOf(model);
    return {
      model: entry,
      variant: i % entry.variants.length,
      ...position,
      y: position.y - entry.sink * scale,
      turn: (turnDegrees * Math.PI) / 180,
      scale,
    };
  });

  const scattered = layout.decoration.scatter.flatMap((scatter) => {
    const model = modelOf(scatter.model);
    const random = new SeededRandom(scatter.seed);
    const clearance = model.collider ? SOLID_CLEARANCE : CLEARANCE;
    const surfaceAt = (x: number, z: number): number | null => {
      if (scatter.on === 'valley') {
        return grounds.some((ground) => covers(ground, x, z, -CLIFF_CLEARANCE))
          ? null
          : heightAt(x, z);
      }
      if (important.some((place) => Math.hypot(place.x - x, place.z - z) < clearance)) return null;
      // Uma pedra sobre a lava pareceria um lugar seguro para pisar.
      if (zones.some((zone) => covers(zone, x, z, -EDGE_MARGIN))) return null;
      return highestAt(grounds, x, z);
    };
    return scatterPoints(scatter, random, surfaceAt).map((point): PlacedDecoration => {
      const scale = scatter.scale[0] + random.next() * (scatter.scale[1] - scatter.scale[0]);
      return {
        model,
        variant: Math.floor(random.next() * model.variants.length),
        ...point,
        y: point.y - model.sink * scale,
        turn: random.next() * Math.PI * 2,
        scale,
      };
    });
  });
  return [...props, ...scattered];
}

/** Centro do cilindro de colisão, que gira e cresce junto com a planta. */
export function colliderOf({ model, x, y, z, turn, scale }: PlacedDecoration) {
  const { collider } = model;
  if (!collider) return null;
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  return {
    x: x + (collider.x * cos + collider.z * sin) * scale,
    y,
    z: z + (collider.z * cos - collider.x * sin) * scale,
    radius: collider.radius * scale,
    height: collider.height * scale,
  };
}

function scatterPoints(
  { center, width, depth, density, clump }: Scatter,
  random: SeededRandom,
  surfaceAt: (x: number, z: number) => number | null,
) {
  const count = Math.round((width * depth * density) / 100);
  const anywhere = () => ({
    x: center.x + (random.next() - 0.5) * width,
    z: center.z + (random.next() - 0.5) * depth,
  });
  // Plantas em grupos, com clareiras entre eles, parecem natureza; por igual, parecem horta.
  const centers = Array.from({ length: Math.ceil(count / PLANTS_PER_CLUMP) }, anywhere);
  const points: { x: number; y: number; z: number }[] = [];
  for (let tries = 0; points.length < count && tries < count * TRIES_PER_PLANT; tries++) {
    let { x, z } = anywhere();
    const middle = centers[tries % centers.length];
    if (clump > 0 && middle) {
      const angle = random.next() * Math.PI * 2;
      const radius = random.next() * clump;
      x = middle.x + Math.cos(angle) * radius;
      z = middle.z + Math.sin(angle) * radius;
    }
    const y = surfaceAt(x, z);
    if (y !== null) points.push({ x, y, z });
  }
  return points;
}

function highestAt(grounds: readonly Surface[], x: number, z: number): number | null {
  const heights = grounds
    .filter((ground) => covers(ground, x, z, EDGE_MARGIN))
    .map((ground) => ground.y);
  return heights.length > 0 ? Math.max(...heights) : null;
}

function importantPlaces(layout: LevelLayout): readonly { x: number; z: number }[] {
  return [
    layout.start,
    ...layout.collectibles,
    ...layout.enemies,
    ...layout.hazards,
    ...layout.checkpoints,
    ...(layout.exit ? [layout.exit] : []),
  ].map(({ position }) => position);
}

function modelOf(name: string): DecorationModel {
  const model = DECORATION[name];
  if (!model) throw new Error(`Decoração desconhecida: ${name}`);
  return model;
}
