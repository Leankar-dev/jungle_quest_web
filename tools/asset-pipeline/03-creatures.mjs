/**
 * Gera os chefes (golems) e inimigos (rastejantes) de cada mundo com a rocha escaneada daquele mundo.
 * A animação é de nós rígidos (sem skinning): pedra não dobra, então é mais leve e mais convincente.
 */
import path from 'node:path';
import { AnimationClip, Euler, Group, MathUtils, Mesh, MeshStandardMaterial, Quaternion, QuaternionKeyframeTrack, SphereGeometry, VectorKeyframeTrack } from 'three';
import { OUT } from './config.mjs';
import { exportGlb, saveOptimized } from './export-utils.mjs';
import { boxUv, crystal, merge, place, rock } from './geo.mjs';
import { THEMES, pbr } from './themes.mjs';

const rad = MathUtils.degToRad;
const materials = (world) => {
  const { glow, intensity, tint } = THEMES[world];
  return {
    rock: new MeshStandardMaterial({ name: 'rock', color: tint, roughness: 1, metalness: 0 }),
    glow: new MeshStandardMaterial({ name: 'glow', color: 0x111111, emissive: glow, emissiveIntensity: intensity, roughness: 0.4 }),
    accent: new MeshStandardMaterial(world === 'ice'
      ? { name: 'accent', color: 0x9fe4ff, emissive: 0x1a6f9c, emissiveIntensity: 0.6, roughness: 0.12, transparent: true, opacity: 0.86 }
      : { name: 'accent', color: { forest: 0x4c6b2a, desert: 0xc79a4a, volcano: 0x1b1412 }[world], roughness: world === 'desert' ? 0.35 : 0.9, metalness: world === 'desert' ? 0.9 : 0 }),
  };
};
const ball = (r, pos, squash = [1, 1, 1]) => boxUv(new SphereGeometry(r, 12, 8).scale(...squash).translate(...pos));
function joint(name, parent, [x, y, z], parts, mats) {
  const node = new Group(); node.name = name; node.position.set(x, y, z); parent.add(node);
  for (const [key, list] of Object.entries(parts)) if (list.length) {
    const m = new Mesh(merge(list), mats[key]); m.name = `${name}_${key}`; node.add(m);
  }
  return node;
}
/** frames: [tempo, { nó: [rotX, rotY, rotZ] | { p: [dx, dy, dz], r: [...] } }]; nó ausente = pose neutra. */
function clip(root, name, frames, ease = true) {
  const nodes = new Set(frames.flatMap(([, pose]) => Object.keys(pose)));
  const tracks = [];
  const dense = [];
  for (let i = 1; i < frames.length; i++) {
    const [t0, t1] = [frames[i - 1][0], frames[i][0]];
    const steps = Math.max(1, Math.round((t1 - t0) * 24));
    for (let s = i === 1 ? 0 : 1; s <= steps; s++) dense.push([t0 + ((t1 - t0) * s) / steps, i, ease ? MathUtils.smoothstep(s / steps, 0, 1) : s / steps]);
  }
  for (const n of nodes) {
    const node = root.getObjectByName(n);
    const get = (i, k) => { const v = frames[i][1][n]; return (Array.isArray(v) ? (k === 'r' ? v : null) : v?.[k]) ?? [0, 0, 0]; };
    const times = dense.map(([t]) => t);
    const mix = (i, k, a) => get(i - 1, k).map((v, j) => MathUtils.lerp(v, get(i, k)[j], a));
    tracks.push(new QuaternionKeyframeTrack(`${n}.quaternion`, times, dense.flatMap(([, i, a]) => new Quaternion().setFromEuler(new Euler(...mix(i, 'r', a).map(rad))).toArray())));
    if (frames.some(([, p]) => p[n]?.p)) tracks.push(new VectorKeyframeTrack(`${n}.position`, times, dense.flatMap(([, i, a]) => mix(i, 'p', a).map((v, j) => v + node.position.getComponent(j)))));
  }
  return new AnimationClip(name, frames.at(-1)[0], tracks);
}

function golem(world, seed) {
  const m = materials(world);
  const r = (s, size, pos, rot) => place(rock(seed + s, size, { uvScale: 0.35 }), pos, rot);
  const spikes = (list) => list.map(([pos, rot, radius, height]) => place(crystal(radius, height, world === 'desert' ? 0.12 : 0.55), pos, rot));
  const root = new Group(); root.name = `Golem_${world}`;
  const hips = joint('hips', root, [0, 1.55, 0], { rock: [r(1, [0.62, 0.42, 0.5], [0, 0, 0])], glow: [ball(0.36, [0, 0.42, 0])] }, m);
  const torsoAccent = {
    forest: spikes([[[-0.75, 1.05, -0.2], [-0.2, 0, 0.5], 0.12, 0.8], [[0.8, 1.05, -0.2], [-0.2, 0, -0.5], 0.12, 0.95], [[0.4, 1.2, -0.45], [-0.6, 0, -0.2], 0.1, 0.7]]),
    desert: spikes([[[-0.85, 0.95, 0], [0, 0, 0.35], 0.24, 0.55], [[0.85, 0.95, 0], [0, 0, -0.35], 0.24, 0.55]]),
    ice: spikes([[[-0.8, 0.95, -0.1], [0, 0, 0.6], 0.2, 1.1], [[0.8, 0.95, -0.1], [0, 0, -0.6], 0.2, 1.2], [[-0.4, 1.1, -0.5], [-0.7, 0, 0.3], 0.18, 1.1], [[0.4, 1.1, -0.5], [-0.7, 0, -0.3], 0.18, 0.9], [[0, 1.0, -0.6], [-0.9, 0, 0], 0.22, 1.3]]),
    volcano: spikes([[[-0.6, 1.0, -0.4], [-0.5, 0, 0.4], 0.2, 0.9], [[0.6, 1.0, -0.4], [-0.5, 0, -0.4], 0.2, 1.0], [[0, 1.05, -0.55], [-0.7, 0, 0], 0.24, 1.1]]),
  }[world];
  const torso = joint('torso', hips, [0, 0.5, 0], {
    rock: [r(2, [1.0, 0.78, 0.68], [0, 0.6, 0]), r(3, [0.5, 0.42, 0.42], [-0.78, 0.92, 0]), r(4, [0.52, 0.44, 0.42], [0.78, 0.92, 0]), r(5, [0.6, 0.5, 0.35], [0, 0.55, -0.5]), r(6, [0.4, 0.34, 0.24], [-0.4, 0.68, 0.52]), r(7, [0.4, 0.34, 0.24], [0.42, 0.66, 0.52])],
    glow: [ball(0.2, [0, 0.5, 0.62], [0.8, 1.5, 0.7])], accent: torsoAccent,
  }, m);
  joint('head', torso, [0, 1.28, 0.28], {
    rock: [r(8, [0.36, 0.34, 0.36], [0, 0.18, 0]), r(9, [0.38, 0.13, 0.2], [0, 0.34, 0.24]), r(10, [0.27, 0.15, 0.22], [0, -0.06, 0.18])],
    glow: [ball(0.065, [-0.14, 0.2, 0.36]), ball(0.065, [0.14, 0.2, 0.36])],
    accent: world === 'desert' ? spikes([[[0, 0.42, 0.05], [0, 0, 0], 0.2, 0.32]]) : spikes([[[-0.2, 0.36, 0], [0, 0, 0.5], 0.07, 0.45], [[0.2, 0.36, 0], [0, 0, -0.5], 0.07, 0.45]]),
  }, m);
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const k = s === 1 ? 20 : 40;
    const arm = joint(`arm_${side}`, torso, [s * 1.2, 0.92, 0], { rock: [r(k, [0.33, 0.5, 0.33], [s * 0.08, -0.38, 0])], glow: [ball(0.2, [s * 0.1, -0.85, 0])] }, m);
    joint(`forearm_${side}`, arm, [s * 0.1, -0.88, 0], { rock: [r(k + 1, [0.4, 0.55, 0.4], [0, -0.45, 0.05]), r(k + 2, [0.46, 0.4, 0.46], [0, -1.02, 0.1])], accent: world === 'forest' || world === 'desert' ? [] : spikes([[[s * 0.3, -0.45, 0], [0, 0, -s * 1.9], 0.11, 0.6]]) }, m);
    const leg = joint(`leg_${side}`, hips, [s * 0.42, -0.2, 0], { rock: [r(k + 3, [0.34, 0.42, 0.36], [0, -0.3, 0])], glow: [ball(0.18, [0, -0.68, 0])] }, m);
    joint(`shin_${side}`, leg, [0, -0.7, 0], { rock: [r(k + 4, [0.34, 0.4, 0.36], [0, -0.26, 0]), r(k + 5, [0.4, 0.17, 0.52], [0, -0.5, 0.12])] }, m);
  }
  const c = (...a) => clip(root, ...a);
  const step = (a) => ({ leg_L: [-a, 0, 0], shin_L: [a > 0 ? 8 : 26, 0, 0], leg_R: [a, 0, 0], shin_R: [a > 0 ? 26 : 8, 0, 0], arm_L: [a * 0.8, 0, 6], arm_R: [-a * 0.8, 0, -6], torso: [6, a * 0.35, 0], hips: { p: [0, -0.08, 0], r: [0, 0, a * 0.12] } });
  const pass = (z) => ({ hips: { p: [0, 0.05, 0], r: [0, 0, z] }, torso: [6, 0, -z] });
  const raise = { arm_L: [-165, 0, 12], arm_R: [-165, 0, -12], forearm_L: [-20, 0, 0], forearm_R: [-20, 0, 0], torso: [-16, 0, 0], head: [-10, 0, 0] };
  const smash = { arm_L: [-62, 0, -8], arm_R: [-62, 0, 8], torso: [48, 0, 0], head: [-30, 0, 0], hips: { p: [0, -0.24, 0] }, leg_L: [-34, 0, 0], shin_L: [48, 0, 0], leg_R: [-34, 0, 0], shin_R: [48, 0, 0] };
  const down = { hips: { p: [0, -1.12, 0.2], r: [22, 0, 0] }, torso: [38, 10, 0], head: [35, 0, 14], leg_L: [-88, 0, 12], leg_R: [-76, 0, -14], shin_L: [60, 0, 0], shin_R: [50, 0, 0], arm_L: [-35, 0, 42], arm_R: [-30, 0, -46] };
  return [root, [
    c('idle', [[0, {}], [1.4, { torso: [3, 0, 0], head: [-3, 5, 0], arm_L: [0, 0, 5], arm_R: [0, 0, -5], hips: { p: [0, -0.03, 0] } }], [2.8, {}]]),
    c('walk', [[0, step(28)], [0.4, pass(3)], [0.8, step(-28)], [1.2, pass(-3)], [1.6, step(28)]]),
    c('attack_slam', [[0, {}], [0.7, raise], [1.0, raise], [1.15, smash], [1.55, smash], [2.1, {}]]),
    c('attack_throw', [[0, {}], [0.6, { arm_R: [-175, 0, -14], forearm_R: [-55, 0, 0], torso: [-10, -28, 0] }], [0.85, { arm_R: [-175, 0, -14], forearm_R: [-55, 0, 0], torso: [-10, -28, 0] }], [1.0, { arm_R: [-70, 0, 6], torso: [20, 26, 0] }], [1.6, {}]]),
    c('roar', [[0, {}], [0.4, { torso: [14, 0, 0], arm_L: [10, 0, 10], arm_R: [10, 0, -10] }], [0.8, { torso: [-20, 0, 0], head: [-26, 0, 0], arm_L: [-10, 0, 62], arm_R: [-10, 0, -62], forearm_L: [-60, 0, 0], forearm_R: [-60, 0, 0] }], [1.7, { torso: [-22, 0, 0], head: [-22, 6, 0], arm_L: [-10, 0, 66], arm_R: [-10, 0, -66], forearm_L: [-66, 0, 0], forearm_R: [-66, 0, 0] }], [2.2, {}]]),
    c('hit', [[0, {}], [0.1, { torso: [-16, 12, 0], head: [-14, 0, 6] }], [0.45, {}]]),
    c('stunned', [[0, { torso: [26, 0, 5], head: [22, 0, 8], arm_L: [-24, 0, 4], arm_R: [-24, 0, -4] }], [0.9, { torso: [28, 0, -5], head: [22, 0, -8], arm_L: [-28, 0, 4], arm_R: [-28, 0, -4] }], [1.8, { torso: [26, 0, 5], head: [22, 0, 8], arm_L: [-24, 0, 4], arm_R: [-24, 0, -4] }]]),
    c('death', [[0, {}], [0.5, { torso: [-18, 0, 0], head: [-20, 0, 0], arm_L: [-20, 0, 40], arm_R: [-20, 0, -40] }], [1.4, down], [2.2, down]]),
  ]];
}

function crawler(world, seed) {
  const m = materials(world);
  const r = (s, size, pos, rot) => place(rock(seed + s, size, { detail: 4, uvScale: 0.9 }), pos, rot);
  const root = new Group(); root.name = `Crawler_${world}`;
  const body = joint('body', root, [0, 0.36, 0], {
    rock: [r(1, [0.34, 0.2, 0.42], [0, 0.04, -0.05]), r(2, [0.24, 0.16, 0.22], [0, 0, 0.36]), r(3, [0.2, 0.14, 0.26], [0, 0.18, -0.12])],
    glow: [ball(0.04, [-0.09, 0.07, 0.54]), ball(0.04, [0.09, 0.07, 0.54]), ball(0.16, [0, -0.1, 0.1], [1.3, 0.6, 1.6])],
    accent: [-0.3, -0.05, 0.2].map((z, i) => place(crystal(0.05, 0.3 - i * 0.04, 0.6), [0, 0.2, z], [-0.5, 0, 0])),
  }, m);
  const legs = [];
  for (const [side, s] of [['L', 1], ['R', -1]]) [0.28, 0, -0.28].forEach((z, i) => {
    const id = `${side}${i}`; legs.push([id, s, i]);
    const pivot = new Group(); pivot.name = `pivot_${id}`; pivot.position.set(s * 0.26, 0, z); pivot.rotation.y = -s * (0.5 - i * 0.5); body.add(pivot);
    const leg = joint(`leg_${id}`, pivot, [0, 0, 0], { rock: [r(10 + i + (s > 0 ? 0 : 5), [0.2, 0.06, 0.07], [s * 0.16, 0.08, 0], [0, 0, s * 0.45])] }, m);
    joint(`foot_${id}`, leg, [s * 0.32, 0.15, 0], { rock: [r(20 + i + (s > 0 ? 0 : 5), [0.055, 0.27, 0.055], [s * 0.06, -0.25, 0], [0, 0, s * 0.2])] }, m);
  });
  const gait = (phase) => ({ ...Object.fromEntries(legs.map(([id, s, i]) => { const a = ((i + (s > 0 ? 0 : 1)) % 2 ? 1 : -1) * phase; return [`leg_${id}`, [0, s * a * 20, s * (a > 0 ? 9 : 0)]]; })), body: { p: [0, 0.015 * Math.abs(phase), 0], r: [0, phase * 3, phase * 2] } });
  const curl = Object.fromEntries(legs.flatMap(([id, s]) => [[`leg_${id}`, [0, 0, s * 62]], [`foot_${id}`, [0, 0, -s * 70]]]));
  return [root, [
    clip(root, 'idle', [[0, {}], [0.9, { body: { p: [0, 0.025, 0], r: [2, 0, 0] } }], [1.8, {}]]),
    clip(root, 'walk', [[0, gait(1)], [0.22, gait(-1)], [0.44, gait(1)]]),
    clip(root, 'attack', [[0, {}], [0.28, { body: { p: [0, 0.06, -0.16], r: [-22, 0, 0] } }], [0.4, { body: { p: [0, 0.04, 0.3], r: [14, 0, 0] } }], [0.75, {}]]),
    clip(root, 'death', [[0, {}], [0.25, { body: { p: [0, 0.35, 0], r: [0, 0, 95] } }], [0.55, { body: { p: [0, -0.08, 0], r: [0, 0, 180] }, ...curl }], [1.1, { body: { p: [0, -0.08, 0], r: [0, 0, 180] }, ...curl }]]),
  ]];
}
await Promise.all(Object.keys(THEMES).map(async (world, i) => {
  const maps = { rock: await pbr(world, 'rock') };
  const [boss, bossClips] = golem(world, 100 * (i + 1));
  await saveOptimized(await exportGlb(boss, bossClips), path.join(OUT, 'models/characters', `boss_golem_${world}.glb`), maps);
  const [minion, minionClips] = crawler(world, 1000 * (i + 1));
  await saveOptimized(await exportGlb(minion, minionClips), path.join(OUT, 'models/characters', `enemy_crawler_${world}.glb`), maps);
}));
