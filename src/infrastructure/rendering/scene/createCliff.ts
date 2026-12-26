import { BufferGeometry, Float32BufferAttribute, PlaneGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type Surface } from '@application/levels/surfaces';

/** Profundidade de cada anel da encosta. Mais anéis perto do topo, onde o jogador olha. */
const RING_DEPTHS = [0, 0.25, 0.7, 1.4, 2.6, 4.5, 7.5, 12, 18];
const SPACING = 1.2;

/**
 * Bloco de terra: topo plano, exatamente do tamanho do colisor, e encosta irregular até o vale.
 * A encosta só se afasta da borda para fora e abaixo do topo: a beirada que se vê é a real.
 */
export function createCliff(
  { x, y, z, width, depth }: Surface,
  bottom: number,
  tileMeters: number,
): BufferGeometry {
  const top = new PlaneGeometry(width, depth, Math.ceil(width / 2), Math.ceil(depth / 2));
  top.rotateX(-Math.PI / 2);
  top.translate(x, y, z);
  const position = top.getAttribute('position');
  const uv = top.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / tileMeters, -position.getZ(i) / tileMeters);
  }

  const side = createSide({ x, y, z, width, depth }, bottom, tileMeters);
  const cliff = mergeGeometries([top, side]) as BufferGeometry | null;
  top.dispose();
  side.dispose();
  if (!cliff) throw new Error('Topo e encosta têm atributos diferentes');
  return cliff;
}

function createSide(surface: Surface, bottom: number, tileMeters: number): BufferGeometry {
  const outline = createOutline(surface);
  const positions: number[] = [];
  const uvs: number[] = [];
  const height = surface.y - bottom;
  const depths = [...RING_DEPTHS.filter((ring) => ring < height), height];
  for (const ring of depths) {
    for (const { x, z, outX, outZ, distance } of outline) {
      const out = bulge(x, z, ring);
      positions.push(x + outX * out, surface.y - ring, z + outZ * out);
      uvs.push(distance / tileMeters, -ring / tileMeters);
    }
  }

  const index: number[] = [];
  const columns = outline.length;
  for (let row = 0; row < depths.length - 1; row++) {
    for (let column = 0; column < columns - 1; column++) {
      const a = row * columns + column;
      const below = a + columns;
      index.push(a, below, a + 1, below, below + 1, a + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Quanto a rocha sai da borda: zero no topo, irregular e mais larga embaixo. */
function bulge(x: number, z: number, depth: number): number {
  const waves =
    Math.sin(x * 1.1 + z * 0.7 + depth * 1.3) + Math.sin(x * 0.5 - z * 1.3 + depth * 0.6);
  return Math.min(1, depth) * (0.3 + waves * 0.13) + depth * 0.09;
}

/** Contorno do retângulo, visto de cima no sentido anti-horário, com a direção "para fora". */
function createOutline({ x, z, width, depth }: Surface) {
  const [w, d] = [width / 2, depth / 2];
  const corners = [
    [-w, -d],
    [-w, d],
    [w, d],
    [w, -d],
    [-w, -d],
  ] as const;
  const points: { x: number; z: number; outX: number; outZ: number; distance: number }[] = [];
  let walked = 0;
  corners.slice(1).forEach(([toX, toZ], i) => {
    const [fromX, fromZ] = corners[i] ?? corners[0];
    const length = Math.hypot(toX - fromX, toZ - fromZ);
    const steps = Math.max(1, Math.round(length / SPACING));
    for (let step = i === 0 ? 0 : 1; step <= steps; step++) {
      const localX = fromX + ((toX - fromX) * step) / steps;
      const localZ = fromZ + ((toZ - fromZ) * step) / steps;
      points.push({
        x: x + localX,
        z: z + localZ,
        outX: Math.abs(localX) > w - 1e-6 ? Math.sign(localX) : 0,
        outZ: Math.abs(localZ) > d - 1e-6 ? Math.sign(localZ) : 0,
        distance: walked + (length * step) / steps,
      });
    }
    walked += length;
  });
  return points;
}
