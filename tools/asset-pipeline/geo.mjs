/** Geometria procedural compartilhada: pedras facetadas com UV em caixa. */
import { BufferAttribute, BoxGeometry, IcosahedronGeometry, Vector3 } from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Projeta a textura pela face dominante: evita textura esticada sem precisar de unwrap manual. */
export function boxUv(geometry, scale = 1) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  const [a, b, c, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    n.subVectors(b, a).cross(c.clone().sub(a));
    const [x, y, z] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
    [a, b, c].forEach((v, k) => {
      const [u, w] = y >= x && y >= z ? [v.x, v.z] : x >= z ? [v.z, v.y] : [v.x, v.y];
      uv.set([u * scale, w * scale], (i + k) * 2);
    });
  }
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  return g;
}
const finish = (g, uvScale) => {
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  return boxUv(toCreasedNormals(mergeVertices(g, 1e-4), 0.6), uvScale);
};
/** Pedra = esfera "lapidada" por planos aleatórios + pequena irregularidade. */
export function rock(seed, [sx, sy, sz], { detail = 6, cuts = 14, uvScale = 0.5 } = {}) {
  const random = rng(seed);
  const planes = Array.from({ length: cuts }, () => {
    const z = random() * 2 - 1; const t = random() * Math.PI * 2; const r = Math.sqrt(1 - z * z);
    return [new Vector3(r * Math.cos(t), z, r * Math.sin(t)), 0.66 + random() * 0.24];
  });
  const g = new IcosahedronGeometry(1, detail);
  const p = g.attributes.position; const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (const [n, d] of planes) { const over = v.dot(n) - d; if (over > 0) v.addScaledVector(n, -over); }
    const k = 1 + 0.022 * (Math.sin(v.x * 9 + seed) * Math.sin(v.y * 11 + seed) + Math.sin(v.z * 13 - seed));
    p.setXYZ(i, v.x * k * sx, v.y * k * sy, v.z * k * sz);
  }
  return finish(g, uvScale);
}
/** Bloco de construção com quinas gastas. */
export function block(seed, [w, h, d], { wear = 0.05, uvScale = 0.5, segments = 6 } = {}) {
  const random = rng(seed); const phase = random() * 10;
  const g = new BoxGeometry(w, h, d, Math.ceil(w * segments / 2), Math.ceil(h * segments / 2) + 1, Math.ceil(d * segments / 2));
  const p = g.attributes.position; const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const edges = [Math.abs(v.x) > w / 2 - 1e-3, Math.abs(v.y) > h / 2 - 1e-3, Math.abs(v.z) > d / 2 - 1e-3].filter(Boolean).length;
    if (edges > 1) v.multiplyScalar(1 - wear * 0.5 * (1.1 + Math.sin(v.x * 7 + phase) * Math.cos(v.z * 5 + phase * 2)) / Math.max(w, h, d));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return finish(g, uvScale);
}
/** Cristal hexagonal pontudo, base em y=0. */
export function crystal(radius, height, tip = 0.35, sides = 6) {
  const ring = (y, r) => Array.from({ length: sides }, (_, i) => new Vector3(Math.cos((i / sides) * 2 * Math.PI) * r, y, Math.sin((i / sides) * 2 * Math.PI) * r));
  const [lo, hi, top] = [ring(0, radius * 0.8), ring(height * (1 - tip), radius), new Vector3(radius * 0.15, height, 0)];
  const v = [];
  for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; v.push(lo[i], hi[i], hi[j], lo[i], hi[j], lo[j], hi[i], top, hi[j], lo[i], lo[j], new Vector3()); }
  const g = new BoxGeometry().toNonIndexed();
  g.setAttribute('position', new BufferAttribute(new Float32Array(v.flatMap((p) => p.toArray())), 3));
  g.deleteAttribute('uv'); g.computeVertexNormals();
  return boxUv(g, 1);
}
export const merge = (list) => mergeGeometries(list.map((g) => {
  const n = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k);
  return n;
}));
export const place = (g, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0]) => g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
