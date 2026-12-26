import { type BufferGeometry, Float32BufferAttribute, PlaneGeometry } from 'three';
import { type Surface } from '@application/levels/surfaces';

const CELL_METERS = 0.3;
/** Largura da borda que se mistura ao chão. */
const SOFT_EDGE = 0.5;
/** Quanto a borda entra e sai, em volta da linha da regra (`GroundMap`). */
const MEANDER = 0.35;
/** Acima do chão só o bastante para os dois não disputarem o mesmo pixel. */
const LIFT = 0.015;

/** Mancha sobre um chão, com a borda irregular e transparente. Usa a cor por vértice (RGBA). */
export function createPatchGeometry(
  { x, y, z, width, depth }: Surface,
  tileMeters: number,
): BufferGeometry {
  const geometry = new PlaneGeometry(
    width,
    depth,
    Math.ceil(width / CELL_METERS),
    Math.ceil(depth / CELL_METERS),
  );
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(x, y + LIFT, z);
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  const colors: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const [px, pz] = [position.getX(i), position.getZ(i)];
    uv.setXY(i, px / tileMeters, -pz / tileMeters);
    const toEdge = Math.min(width / 2 - Math.abs(px - x), depth / 2 - Math.abs(pz - z));
    const waves = Math.sin(px * 1.9 + pz * 0.8) * Math.sin(pz * 2.3 - px * 0.5);
    const alpha = (toEdge - MEANDER * (1 + waves)) / SOFT_EDGE;
    colors.push(1, 1, 1, Math.min(1, Math.max(0, alpha)));
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4));
  return geometry;
}
