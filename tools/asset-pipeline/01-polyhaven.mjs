/**
 * Baixa HDRIs, texturas PBR e modelos do Poly Haven (CC0) e otimiza tudo para a web.
 * Uso: node 01-polyhaven.mjs [hdris|textures|<id do modelo>]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { MeshoptSimplifier } from 'meshoptimizer';
import { dedup, meshopt, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { Logger } from '@gltf-transform/core';
import { MeshoptEncoder } from 'meshoptimizer';
import { CACHE, HDRIS, MODELS, OUT, TEXTURES } from './config.mjs';
import { countTriangles, io } from './gltf-utils.mjs';

const API = 'https://api.polyhaven.com/files/';
const only = process.argv[2];

async function download(url, file) {
  try { await fs.access(file); return file; } catch { /* ainda não está no cache */ }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, Buffer.from(await res.arrayBuffer()));
  return file;
}
const filesOf = async (id) => (await fetch(API + id)).json();

async function hdri(world, id) {
  const files = await filesOf(id);
  await download(files.hdri['2k'].hdr.url, path.join(OUT, 'hdri', `${world}.hdr`));
  console.log('hdri', world);
}

async function texture(world, role, id) {
  const files = await filesOf(id);
  const dir = path.join(OUT, 'textures', world);
  await fs.mkdir(dir, { recursive: true });
  const maps = { color: ['Diffuse', 2048, 82], normal: ['nor_gl', 2048, 88], arm: ['arm', 1024, 80] };
  await Promise.all(Object.entries(maps).map(async ([name, [key, size, quality]]) => {
    const src = await download(files[key]['2k'].jpg.url, path.join(CACHE, 'textures', `${id}_${name}.jpg`));
    await sharp(src).resize(size, size).webp({ quality }).toFile(path.join(dir, `${role}_${name}.webp`));
  }));
  console.log('texture', world, role);
}

/**
 * Folhagem não pode ser simplificada como uma pedra: colapsar arestas destrói as folhas.
 * Em vez disso removemos folhas inteiras ("ilhas" da malha) e aumentamos as que ficam.
 */
function thinFoliage(prim, ratio) {
  const pos = prim.getAttribute('POSITION');
  const idx = prim.getIndices();
  const indices = idx.getArray();
  const array = Float32Array.from(pos.getArray());
  const parent = Uint32Array.from({ length: pos.getCount() }, (_, i) => i);
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  for (let i = 0; i < indices.length; i += 3) {
    const root = find(indices[i]);
    parent[find(indices[i + 1])] = root;
    parent[find(indices[i + 2])] = root;
  }
  const islands = new Map();
  for (let i = 0; i < indices.length; i += 3) {
    const root = find(indices[i]);
    if (!islands.has(root)) islands.set(root, []);
    islands.get(root).push(i);
  }
  const grow = Math.min(3.2, Math.sqrt(1 / ratio) * 0.95);
  const kept = [];
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const faces of islands.values()) {
    if (random() > ratio) continue;
    const vertices = new Set();
    for (const f of faces) for (let k = 0; k < 3; k++) { vertices.add(indices[f + k]); kept.push(indices[f + k]); }
    if (grow <= 1) continue;
    const c = [0, 0, 0];
    for (const v of vertices) for (let k = 0; k < 3; k++) c[k] += array[v * 3 + k] / vertices.size;
    for (const v of vertices) for (let k = 0; k < 3; k++) array[v * 3 + k] = c[k] + (array[v * 3 + k] - c[k]) * grow;
  }
  pos.setArray(array);
  idx.setArray(new Uint32Array(kept));
  return islands.size;
}

async function model({ world, id, tris }) {
  const files = await filesOf(id);
  const { gltf } = files.gltf['1k'];
  const dir = path.join(CACHE, 'models', id);
  const main = await download(gltf.url, path.join(dir, `${id}.gltf`));
  await Promise.all(Object.entries(gltf.include).map(([rel, f]) => {
    const file = path.resolve(dir, rel);
    if (!file.startsWith(path.resolve(dir) + path.sep)) throw new Error(`caminho inválido: ${rel}`);
    return download(f.url, file);
  }));
  const doc = await io.read(main);
  doc.setLogger(new Logger(Logger.Verbosity.WARN));
  const before = countTriangles(doc);
  const ratio = tris / before;
  if (ratio < 0.95) {
    await doc.transform(weld());
    const isFoliage = (p) => world !== 'common' && p.getMaterial()?.getAlphaMode() !== 'OPAQUE';
    let foliage = 0;
    for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
      if (!isFoliage(p)) continue;
      const islands = thinFoliage(p, Math.max(ratio, 0.004));
      foliage++;
      console.log(`  ${id}/${p.getMaterial().getName()}: ${islands} ilhas`);
    }
    await MeshoptSimplifier.ready;
    const now = countTriangles(doc);
    if (now > tris * 1.05) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: tris / now, error: foliage ? 0.02 : 0.06 }));
  }
  await doc.transform(
    dedup(), prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  const file = path.join(OUT, 'models', world, `${id}.glb`);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await io.write(file, doc);
  const { size } = await fs.stat(file);
  console.log('model', world, id, Math.round(before), '->', Math.round(countTriangles(doc)), 'tris', (size / 1e6).toFixed(2), 'MB');
}

async function pool(jobs, limit = 5) {
  const queue = [...jobs];
  await Promise.all(Array.from({ length: limit }, async () => {
    for (let job; (job = queue.shift());) await job().catch((e) => { console.error('ERRO', e.message); process.exitCode = 1; });
  }));
}
const jobs = [];
if (!only || only === 'hdris') for (const [w, id] of Object.entries(HDRIS)) jobs.push(() => hdri(w, id));
if (!only || only === 'textures') for (const [w, set] of Object.entries(TEXTURES)) for (const [r, id] of Object.entries(set)) jobs.push(() => texture(w, r, id));
for (const m of MODELS) if (!only || only === 'models' || only === m.id) jobs.push(() => model(m));
await pool(jobs);
