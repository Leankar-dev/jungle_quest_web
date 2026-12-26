/** Texturas geradas por código: lava, água, gelo (repetíveis sem emenda) e sprites de partículas. */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { OUT } from './config.mjs';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2147483647 / 7 | 0); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const wrap = (i, n) => ((i % n) + n) % n;
/** u,v em 0..1; a grade dá a volta em `p`, por isso a textura repete sem emenda. */
function noise(u, v, p, s) {
  const [x, y] = [u * p, v * p]; const [i, j] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [smooth(0, 1, x - i), smooth(0, 1, y - j)];
  const h = (a, b) => hash(wrap(a, p), wrap(b, p), s);
  return mix(mix(h(i, j), h(i + 1, j), fx), mix(h(i, j + 1), h(i + 1, j + 1), fx), fy);
}
function fbm(u, v, p, s, octaves = 5) { let [sum, amp, total] = [0, 0.5, 0]; for (let o = 0; o < octaves; o++) { sum += amp * noise(u, v, p << o, s + o); total += amp; amp /= 2; } return sum / total; }
/** Voronoi: distância até a borda da célula — perfeito para rachaduras. */
function cracks(u, v, p, s) {
  const [x, y] = [u * p, v * p]; const [i, j] = [Math.floor(x), Math.floor(y)]; let [a, b, id] = [9, 9, 0];
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const [ci, cj] = [wrap(i + di, p), wrap(j + dj, p)];
    const d = Math.hypot(i + di + hash(ci, cj, s) - x, j + dj + hash(ci, cj, s + 9) - y);
    if (d < a) { b = a; a = d; id = hash(ci, cj, s + 5); } else if (d < b) b = d;
  }
  return [b - a, id];
}
async function write(file, size, channels, pixel, quality = 88) {
  const data = Buffer.alloc(size * size * channels);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) pixel(x / size, y / size).forEach((c, k) => { data[(y * size + x) * channels + k] = clamp(c) * 255; });
  const target = path.join(OUT, 'textures', file);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await sharp(data, { raw: { width: size, height: size, channels } }).webp({ quality }).toFile(target);
}
/** Calcula a altura uma única vez por pixel e deriva o relevo pelas vizinhas (com volta nas bordas). */
function normalOf(height, strength, size) {
  const grid = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) grid[y * size + x] = height(x / size, y / size);
  const at = (x, y) => grid[wrap(y, size) * size + wrap(x, size)];
  return (u, v) => {
    const [x, y] = [Math.round(u * size), Math.round(v * size)];
    const [dx, dy] = [(at(x - 1, y) - at(x + 1, y)) * strength, (at(x, y + 1) - at(x, y - 1)) * strength];
    const l = Math.hypot(dx, dy, 1); return [dx / l / 2 + 0.5, dy / l / 2 + 0.5, 1 / l / 2 + 0.5];
  };
}
const N = 1024;
const lava = (u, v) => { const [w, z] = [fbm(u, v, 4, 1, 4) - 0.5, fbm(u, v, 4, 40, 4) - 0.5]; const [d, id] = cracks(wrap(u + w * 0.12, 1), wrap(v + z * 0.12, 1), 6, 3); return [d, id, fbm(u, v, 16, 7)]; };
const lavaHeight = (u, v) => { const [d, id, n] = lava(u, v); return smooth(0, 0.22, d) * (0.6 + id * 0.3) + n * 0.25; };
const water = (u, v) => fbm(u, v, 6, 11, 5) * 0.6 + fbm(wrap(u + 0.37, 1), wrap(v + 0.21, 1), 11, 23, 4) * 0.4;
const ice = (u, v) => { const [d] = cracks(wrap(u + (fbm(u, v, 5, 3, 3) - 0.5) * 0.1, 1), v, 5, 13); const [d2] = cracks(u, wrap(v + (fbm(u, v, 6, 31, 3) - 0.5) * 0.08, 1), 13, 17); return [1 - smooth(0, 0.05, d), (1 - smooth(0, 0.05, d2)) * 0.45, fbm(u, v, 6, 19)]; };

const spot = (u, v) => Math.hypot(u - 0.5, v - 0.5) * 2;
const S = 256;
const only = process.argv[2]; // opcional: volcano | ice | common | particles
const jobs = [
  () => write('volcano/lava_color.webp', N, 3, (u, v) => { const [d, id, n] = lava(u, v); const c = smooth(0.02, 0.24, d); const k = 0.06 + n * 0.12 + id * 0.03; return [mix(0.9, k * 1.15, c), mix(0.22, k, c), mix(0.02, k * 0.95, c)]; }),
  () => write('volcano/lava_emissive.webp', N, 3, (u, v) => { const [d, , n] = lava(u, v); const h = (1 - smooth(0, 0.26, d)) * (0.7 + n * 0.6); return [h * 1.25, h * h * 0.55, h ** 4 * 0.18]; }),
  () => write('volcano/lava_normal.webp', N, 3, normalOf(lavaHeight, 14, N), 92),
  () => write('common/water_normal.webp', N, 3, normalOf(water, 30, N), 92),
  () => write('ice/ice_color.webp', N, 3, (u, v) => { const [a, b, n] = ice(u, v); const w = clamp(a * 0.6 + b * 0.5 + smooth(0.55, 0.8, n) * 0.45); return [mix(0.3 + n * 0.16, 0.93, w), mix(0.56 + n * 0.16, 0.97, w), mix(0.7 + n * 0.14, 1, w)]; }),
  () => write('ice/ice_normal.webp', N, 3, normalOf((u, v) => { const [a, b, n] = ice(u, v); return n * 0.5 - a * 0.12 - b * 0.06; }, 14, N), 92),
  // R = AO, G = rugosidade, B = metal: mesmo formato "arm" das demais.
  () => write('ice/ice_arm.webp', 512, 3, (u, v) => { const [a, b, n] = ice(u, v); return [1, 0.08 + n * 0.16 + (a + b) * 0.35, 0]; }),
  () => write('common/noise.webp', 512, 3, (u, v) => [fbm(u, v, 4, 1), fbm(u, v, 8, 2), fbm(u, v, 16, 3)], 95),
  () => write('particles/soft.webp', S, 4, (u, v) => { const r = spot(u, v); return [1, 1, 1, Math.max(0, 1 - r) ** 2]; }),
  () => write('particles/smoke.webp', S, 4, (u, v) => { const r = spot(u, v); const n = fbm(u, v, 5, 5); return [n * 0.5 + 0.5, n * 0.5 + 0.5, n * 0.5 + 0.5, (1 - smooth(0.15, 0.95, r + (n - 0.5) * 0.7)) * (0.4 + n * 0.6)]; }),
  () => write('particles/spark.webp', S, 4, (u, v) => { const [x, y] = [Math.abs(u - 0.5) * 2, Math.abs(v - 0.5) * 2]; const f = Math.max(0, 1 - spot(u, v)); return [1, 1, 1, clamp(f ** 3 + f * (0.02 / (x + 0.02) + 0.02 / (y + 0.02)) * 0.8)]; }),
  () => write('particles/snow.webp', S, 4, (u, v) => { const r = spot(u, v); const a = Math.atan2(v - 0.5, u - 0.5); const arm = Math.abs(Math.sin(a * 3)); const t = r * arm; const twig = Math.abs(((r * 6) % 1) - 0.5) < 0.16 && t < 0.2 * (1 - r) + 0.05 ? 0.8 : 0; return [1, 1, 1, r > 0.95 ? 0 : clamp((1 - smooth(0.02, 0.06, t)) + twig + (1 - smooth(0.05, 0.2, r)))]; }),
  () => write('particles/ember.webp', S, 4, (u, v) => { const r = spot(u, v); return [1, mix(0.9, 0.25, smooth(0, 0.6, r)), mix(0.6, 0.02, smooth(0, 0.4, r)), Math.max(0, 1 - r) ** 1.7]; }),
  () => write('particles/leaf.webp', S, 4, (u, v) => { const [x, y] = [(u - 0.5) * 2, (v - 0.5) * 2]; const w = 0.42 * Math.max(0, 1 - y * y) ** 0.8 * (1 - y * 0.25); const vein = Math.min(Math.abs(x) * 9, Math.abs((((y + Math.abs(x) * 0.8) * 5) % 1 + 1) % 1 - 0.5) * 6 + 0.45); const k = 0.6 + clamp(vein) * 0.4; return [0.36 * k, 0.56 * k, 0.16 * k, 1 - smooth(w - 0.02, w + 0.01, Math.abs(x))]; }),
  () => write('particles/ring.webp', S, 4, (u, v) => { const r = spot(u, v); return [1, 1, 1, smooth(0.55, 0.86, r) * (1 - smooth(0.88, 0.98, r))]; }),
];
for (const job of jobs) if (!only || job.toString().includes(`write('${only}/`)) await job();
console.log('texturas procedurais ok');
