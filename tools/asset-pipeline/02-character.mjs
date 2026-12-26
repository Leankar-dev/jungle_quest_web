/**
 * Converte o avatar "Male_Adult_05" (Microsoft Rocketbox, MIT) de FBX para um único GLB:
 *  - junta as animações de captura de movimento no mesmo arquivo;
 *  - remove o deslocamento da raiz (quem move a personagem é a física, não a animação);
 *  - cria por poses-chave os clipes que o pacote não tem: pulo, queda, pouso, dano, morte e ataque.
 */
import './fbx-env.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {
  AnimationClip, Group, MathUtils, MeshStandardMaterial, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack,
} from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CACHE, OUT } from './config.mjs';
import { exportGlb, saveOptimized } from './export-utils.mjs';

const REPO = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/';
const AVATAR = 'Assets/Avatars/Adults/Male_Adult_05/';
const ANIM = 'Assets/Animations/all_animations_max_motextr_';
const MOCAP = {
  idle: ['static/m_idle_breathe_01'],
  idle_look: ['static/m_idle_look_around_01'],
  walk: ['xy/m_walk_neutral'],
  run: ['xy/m_run_neutral'],
  sprint: ['xy/m_run_fast_01'],
  crouch_idle: ['static/m_crouch_idle'],
  victory: ['static/m_cheer_03'],
};

async function source(rel) {
  const file = path.join(CACHE, 'rocketbox', path.basename(rel));
  try { return await fs.readFile(file); } catch { /* baixa abaixo */ }
  const res = await fetch(REPO + rel);
  if (!res.ok) throw new Error(`${res.status} ${rel}`);
  const data = Buffer.from(await res.arrayBuffer());
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, data);
  return data;
}
const parseFbx = (b) => new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');

/** TGA sem compressão (BGR/BGRA) -> sharp. */
function tga(buffer) {
  const [width, height] = [buffer.readUInt16LE(12), buffer.readUInt16LE(14)];
  const channels = buffer[16] / 8;
  if (buffer[2] !== 2) throw new Error('TGA comprimido não suportado');
  const start = 18 + buffer[0];
  const data = Buffer.from(buffer.subarray(start, start + width * height * channels));
  for (let i = 0; i < data.length; i += channels) [data[i], data[i + 2]] = [data[i + 2], data[i]];
  const image = sharp(data, { raw: { width, height, channels } });
  return buffer[17] & 0x20 ? image : image.flip();
}

const avatar = parseFbx(await source(`${AVATAR}Export/Male_Adult_05.fbx`));
const loaded = await Promise.all(Object.entries(MOCAP).map(async ([name, [f]]) => [name, parseFbx(await source(`${ANIM}${f}.max.fbx`))]));
avatar.children.filter((c) => c.isLight).forEach((l) => l.removeFromParent());
avatar.updateMatrixWorld(true);

const bones = new Map();
avatar.traverse((o) => { if (o.isBone) bones.set(o.name, o); });
const ROOT = 'Bip01';

const clips = loaded.map(([name, fbx]) => {
  const clip = fbx.animations[0];
  // Dedos e face ficam na pose do idle; posições só na raiz, pois ossos não esticam.
  clip.tracks = clip.tracks.filter((t) => {
    const [node, prop] = t.name.split('.');
    return bones.has(node) && (prop === 'quaternion' || (node === ROOT && prop === 'position'));
  });
  const root = clip.tracks.find((t) => t.name === `${ROOT}.position`);
  const n = root.times.length;
  const [dx, dz] = [root.values[(n - 1) * 3] - root.values[0], root.values[(n - 1) * 3 + 2] - root.values[2]];
  for (let i = 0; i < n; i++) { root.values[i * 3] -= (dx * i) / (n - 1); root.values[i * 3 + 2] -= (dz * i) / (n - 1); }
  if (Math.abs(dz) > 10) console.log(`clipe ${name}: velocidade natural ${(dz / 100 / clip.duration).toFixed(2)} m/s`);
  return new AnimationClip(name, clip.duration, clip.tracks);
});

/* ---------- Clipes por poses-chave ---------- */
const idle = clips.find((c) => c.name === 'idle');
const rest = new Map();
for (const t of idle.tracks) {
  const [node, prop] = t.name.split('.');
  if (prop === 'quaternion') rest.set(node, new Quaternion().fromArray(t.values, 0));
}
const restRoot = new Vector3().fromArray(idle.tracks.find((t) => t.name === `${ROOT}.position`).values, 0);
const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];

/** Pose = { osso: [grausX, grausY, grausZ] } em eixos do MUNDO, somados à pose de descanso. */
function solvePose({ y = 0, z = 0, ...rotations }) {
  for (const [name, q] of rest) bones.get(name).quaternion.copy(q);
  bones.get(ROOT).position.copy(restRoot).add(new Vector3(0, y, z));
  for (const [name, bone] of bones) { // Map na ordem pai -> filho
    const euler = rotations[name.replace('Bip01_', '')];
    if (!euler) continue;
    bone.parent.updateWorldMatrix(true, false);
    const parent = bone.parent.getWorldQuaternion(new Quaternion());
    const world = parent.clone().multiply(bone.quaternion);
    euler.forEach((deg, i) => world.premultiply(new Quaternion().setFromAxisAngle(AXES[i], MathUtils.degToRad(deg))));
    bone.quaternion.copy(parent.invert().multiply(world));
  }
  return { root: bones.get(ROOT).position.clone(), q: new Map([...rest.keys()].map((n) => [n, bones.get(n).quaternion.clone()])) };
}
function keyframeClip(name, frames) {
  const fps = 30;
  const solved = frames.map(([t, pose]) => [t, solvePose(pose)]);
  const duration = solved.at(-1)[0];
  const count = Math.round(duration * fps) + 1;
  const times = Array.from({ length: count }, (_, i) => (i / (count - 1)) * duration);
  const at = times.map((t) => {
    let i = solved.findIndex(([k]) => k >= t - 1e-6);
    i = Math.max(1, i);
    const [t0, a] = solved[i - 1];
    const [t1, b] = solved[i];
    return [a, b, MathUtils.smoothstep(t, t0, t1)];
  });
  const tracks = [...rest.keys()].map((n) => new QuaternionKeyframeTrack(`${n}.quaternion`, times,
    at.flatMap(([a, b, k]) => a.q.get(n).clone().slerp(b.q.get(n), k).toArray())));
  tracks.push(new VectorKeyframeTrack(`${ROOT}.position`, times, at.flatMap(([a, b, k]) => a.root.clone().lerp(b.root, k).toArray())));
  return new AnimationClip(name, duration, tracks);
}
/** Agachamento com os pés plantados: coxa -a, canela +2a, pé -a. */
const squat = (a) => ({
  y: -80 * (1 - Math.cos(MathUtils.degToRad(a))),
  L_Thigh: [-a, 0, 0], R_Thigh: [-a, 0, 0], L_Calf: [2 * a, 0, 0], R_Calf: [2 * a, 0, 0], L_Foot: [-a, 0, 0], R_Foot: [-a, 0, 0],
});
const AIR = {
  L_Thigh: [-55, 0, 0], L_Calf: [70, 0, 0], R_Thigh: [12, 0, 0], R_Calf: [45, 0, 0], L_Foot: [15, 0, 0], R_Foot: [25, 0, 0],
  Spine1: [10, 0, 0], L_UpperArm: [0, 0, 45], R_UpperArm: [0, 0, -45], L_Forearm: [-45, 0, 0], R_Forearm: [-45, 0, 0],
};
const AIR_B = { ...AIR, L_Thigh: [-45, 0, 0], R_Thigh: [2, 0, 0], L_UpperArm: [0, 0, 58], R_UpperArm: [0, 0, -58] };
clips.push(
  keyframeClip('jump_start', [
    [0, {}], [0.1, { ...squat(38), Spine1: [22, 0, 0], L_UpperArm: [35, 0, 0], R_UpperArm: [35, 0, 0] }],
    [0.24, { L_UpperArm: [-110, 0, 0], R_UpperArm: [-110, 0, 0], L_Foot: [35, 0, 0], R_Foot: [35, 0, 0], Spine1: [-6, 0, 0] }], [0.4, AIR],
  ]),
  keyframeClip('jump_loop', [[0, AIR], [0.4, AIR_B], [0.8, AIR]]),
  keyframeClip('land', [[0, AIR], [0.09, { ...squat(48), Spine1: [28, 0, 0], L_UpperArm: [20, 0, 25], R_UpperArm: [20, 0, -25] }], [0.38, {}]]),
  keyframeClip('hit', [
    [0, {}], [0.1, { ...squat(14), Spine1: [-22, 14, 0], Head: [-14, 0, 0], L_UpperArm: [-40, 0, 30], R_UpperArm: [-30, 0, -30] }], [0.45, {}],
  ]),
  keyframeClip('death', [
    [0, {}], [0.3, { ...squat(32), Spine1: [-18, 0, 0], Head: [-10, 0, 0] }],
    [0.85, { y: -72, z: -45, Pelvis: [-80, 0, 0], L_Thigh: [-25, 0, 0], L_Calf: [35, 0, 0], L_UpperArm: [0, 0, 40], R_UpperArm: [0, 0, -40] }],
    [1.05, { y: -76, z: -48, Pelvis: [-88, 0, 0], L_UpperArm: [0, 0, 35], R_UpperArm: [0, 0, -35], Head: [0, 0, 12] }],
    [1.6, { y: -76, z: -48, Pelvis: [-88, 0, 0], L_UpperArm: [0, 0, 35], R_UpperArm: [0, 0, -35], Head: [0, 0, 16] }],
  ]),
  keyframeClip('attack', [
    [0, {}], [0.18, { Spine1: [-10, -28, 0], R_UpperArm: [-150, 0, -10], R_Forearm: [-50, 0, 0], L_UpperArm: [-25, 0, 15] }],
    [0.32, { ...squat(16), Spine1: [24, 30, 0], R_UpperArm: [-55, 0, 10], R_Forearm: [-10, 0, 0], L_UpperArm: [25, 0, 20] }],
    [0.6, {}],
  ]),
);

/* ---------- Malha, materiais e exportação ---------- */
const mesh = avatar.getObjectByProperty('isSkinnedMesh', true);
mesh.name = 'Explorer_Body';
const old = mesh.geometry;
// FBX conta o V de baixo para cima; glTF, de cima para baixo.
for (let uv = old.attributes.uv, i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
const byMaterial = [0, 1, 2].map((m) => old.groups.filter((g) => g.materialIndex === m)
  .flatMap((g) => Array.from({ length: g.count }, (_, i) => g.start + i)));
old.setIndex(byMaterial.flat());
old.clearGroups();
let start = 0;
byMaterial.forEach((list, m) => { old.addGroup(start, list.length, m); start += list.length; });
const groups = [...old.groups];
mesh.geometry = mergeVertices(old);
mesh.geometry.clearGroups();
groups.forEach((g) => mesh.geometry.addGroup(g.start, g.count, g.materialIndex));
mesh.material = ['body', 'head', 'hair'].map((name) => new MeshStandardMaterial({ name, metalness: 0, roughness: 1 }));
for (const [name, q] of rest) bones.get(name).quaternion.copy(q);
bones.get(ROOT).position.copy(restRoot);

const scene = new Group();
scene.name = 'Explorer';
scene.scale.setScalar(0.01); // centímetros -> metros
scene.add(...avatar.children);

const texture = async (name) => tga(await source(`${AVATAR}Textures/m009_${name}.tga`));
const webp = (img, size, q) => img.resize(size, size).webp({ quality: q }).toBuffer();
/** O mapa especular antigo (brilho) vira rugosidade PBR: mais brilho = menos rugoso. Canal G = roughness. */
async function roughness(part) {
  const { data, info } = await (await texture(`${part}_specular`)).resize(1024, 1024).greyscale().raw().toBuffer({ resolveWithObject: true });
  const rgb = Buffer.alloc(info.width * info.height * 3);
  for (let i = 0; i < info.width * info.height; i++) { rgb[i * 3] = 255; rgb[i * 3 + 1] = 235 - data[i * info.channels] * 0.45; }
  return sharp(rgb, { raw: { width: info.width, height: info.height, channels: 3 } }).webp({ quality: 85 }).toBuffer();
}
const skin = async (part) => ({
  color: await webp(await texture(`${part}_color`), 2048, 84),
  normal: await webp(await texture(`${part}_normal`), 1024, 88),
  arm: await roughness(part), ao: false,
});
const maps = { body: await skin('body'), head: await skin('head'), hair: { color: await webp(await texture('opacity_color'), 1024, 86), mask: true } };
await saveOptimized(await exportGlb(scene, clips), path.join(OUT, 'models/characters/explorer.glb'), maps);
