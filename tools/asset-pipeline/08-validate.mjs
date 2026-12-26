/** Confere todos os assets: abre cada GLB, mede e grava o assets/manifest.json usado pelo jogo. */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { getBounds } from '@gltf-transform/functions';
import { OUT } from './config.mjs';
import { countTriangles, io } from './gltf-utils.mjs';

const REQUIRED = { 'characters/explorer': ['idle', 'walk', 'run', 'sprint', 'jump_start', 'jump_loop', 'land', 'hit', 'death', 'attack', 'victory'], 'characters/boss_golem': ['idle', 'walk', 'attack_slam', 'attack_throw', 'roar', 'hit', 'stunned', 'death'], 'characters/enemy_crawler': ['idle', 'walk', 'attack', 'death'] };
const KIT = ['platform', 'platform_small', 'portal', 'checkpoint', 'spikes', 'projectile'];
const errors = [];
const all = (await fs.readdir(OUT, { recursive: true })).map((f) => f.replaceAll('\\', '/')).filter((f) => path.extname(f)).sort();
const manifest = { models: {}, textures: [], hdri: [], audio: [], ui: [], fonts: [] };
let total = 0;
for (const file of all) {
  const full = path.join(OUT, file);
  const { size } = await fs.stat(full);
  if (!size) errors.push(`${file}: vazio`);
  const group = file.split('/')[0];
  if (file.endsWith('.glb')) {
    const doc = await io.read(full);
    const id = file.slice('models/'.length, -4);
    const clips = doc.getRoot().listAnimations().map((a) => a.getName());
    const scene = doc.getRoot().listScenes()[0];
    const round = (v) => v.map((n) => +n.toFixed(2));
    let nodes = scene.listChildren();
    while (nodes.length === 1 && !nodes[0].getMesh() && !clips.length) nodes = nodes[0].listChildren();
    const { min, max } = getBounds(scene);
    manifest.models[id] = { triangles: Math.round(countTriangles(doc)), bytes: size, ...(doc.getRoot().listSkins().length ? {} : { size: round(max.map((v, i) => v - min[i])) }), ...(clips.length ? { clips } : { nodes: nodes.map((n) => n.getName()) }) };
    for (const [prefix, need] of Object.entries(REQUIRED)) if (id.startsWith(prefix)) need.filter((c) => !clips.includes(c)).forEach((c) => errors.push(`${id}: falta o clipe ${c}`));
    if (id.endsWith('/kit')) KIT.filter((n) => !manifest.models[id].nodes.includes(n)).forEach((n) => errors.push(`${id}: falta o nó ${n}`));
    if (clips.length && id.includes('explorer') && !doc.getRoot().listSkins().length) errors.push(`${id}: sem esqueleto`);
  } else if (Array.isArray(manifest[group])) {
    if (/\.(webp|png|svg)$/.test(file)) await sharp(full).metadata().catch((e) => errors.push(`${file}: ${e.message}`));
    manifest[group].push(file);
  } else continue;
  total += size;
}
await fs.writeFile(path.join(OUT, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`${Object.keys(manifest.models).length} modelos, ${manifest.textures.length} texturas, ${manifest.audio.length} áudios, ${manifest.ui.length} itens de UI — ${(total / 1e6).toFixed(1)} MB`);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('Todos os assets passaram na validação.');
