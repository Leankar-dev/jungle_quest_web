/**
 * Gera os objetos de gameplay. Cada mundo vira UM arquivo kit.glb com vários nós nomeados
 * (platform, platform_small, portal, checkpoint, spikes, projectile...): um download e uma textura para todos.
 */
import path from 'node:path';
import { ExtrudeGeometry, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Shape, SphereGeometry, TorusGeometry, CylinderGeometry, CircleGeometry, ConeGeometry } from 'three';
import { OUT } from './config.mjs';
import { exportGlb, saveOptimized } from './export-utils.mjs';
import { block, boxUv, crystal, merge, place, rng, rock } from './geo.mjs';
import { THEMES, pbr } from './themes.mjs';

const std = (name, o) => new MeshStandardMaterial({ name, ...o });
const gold = std('gold', { color: 0xffc04d, metalness: 1, roughness: 0.22, emissive: 0x6b3a00, emissiveIntensity: 0.35 });
const model = (name, parts) => { const g = new Group(); g.name = name; parts.forEach(([geo, mat, n]) => { const m = new Mesh(geo, mat); m.name = n ?? mat.name; g.add(m); }); return g; };
const save = async (world, name, scene, maps) => saveOptimized(await exportGlb(scene), path.join(OUT, 'models', world, `${name}.glb`), maps);
const bevel = (shape, depth, b) => new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 5, curveSegments: 20 }).center();

function star() {
  const s = new Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5; const r = i % 2 ? 0.17 : 0.36; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  return model('Star', [[bevel(s, 0.06, 0.05), gold]]);
}
function heart() {
  const s = new Shape();
  s.moveTo(0, -0.32); s.bezierCurveTo(-0.5, 0.02, -0.34, 0.36, -0.14, 0.32); s.bezierCurveTo(-0.05, 0.3, 0, 0.22, 0, 0.17);
  s.bezierCurveTo(0, 0.22, 0.05, 0.3, 0.14, 0.32); s.bezierCurveTo(0.34, 0.36, 0.5, 0.02, 0, -0.32);
  return model('Heart', [[bevel(s, 0.08, 0.07), new MeshPhysicalMaterial({ name: 'ruby', color: 0xa3061c, roughness: 0.16, clearcoat: 1, emissive: 0x3a0008, emissiveIntensity: 0.4 })]]);
}
function key() {
  const bow = new TorusGeometry(0.17, 0.045, 10, 28).translate(0, 0.36, 0);
  const parts = [bow, new CylinderGeometry(0.038, 0.038, 0.56, 12).translate(0, -0.08, 0), new CylinderGeometry(0.06, 0.06, 0.05, 14).translate(0, 0.16, 0), block(1, [0.17, 0.05, 0.05], { wear: 0.01 }).translate(0.09, -0.3, 0), block(2, [0.12, 0.05, 0.05], { wear: 0.01 }).translate(0.07, -0.2, 0)];
  return model('Key', [[merge(parts), gold], [boxUv(new SphereGeometry(0.1, 8, 6).scale(1, 1, 0.6).translate(0, 0.36, 0)), std('gem', { color: 0x1c9e6a, emissive: 0x0c9058, emissiveIntensity: 0.7, roughness: 0.1 })]]);
}
await Promise.all([
  save('common', 'star', star()), save('common', 'heart', heart()), save('common', 'key', key()),
  ...Object.entries(THEMES).map(async ([world, theme], i) => {
    const maps = { stone: await pbr(world, 'structure'), rock: await pbr(world, 'rock') };
    const [stoneMat, rockMat] = ['stone', 'rock'].map((name) => std(name, { color: theme.tint, roughness: 1, metalness: 0 }));
    const glow = std('glow', { color: 0x111111, emissive: theme.glow, emissiveIntensity: theme.intensity });
    const seed = 500 * (i + 1); const random = rng(seed);
    const kit = new Group(); kit.name = 'Kit';
    const add = (name, node) => { node.name = name; kit.add(node); };
    // Origem das plataformas no TOPO: posicionar em y = altura onde o pé pisa.
    add('platform', model('Platform', [[merge([block(seed, [4, 0.7, 4]).translate(0, -0.35, 0), place(rock(seed + 1, [1.7, 0.75, 1.7]), [0, -0.95, 0])]), stoneMat]]));
    add('platform_small', model('PlatformSmall', [[merge([block(seed + 2, [2, 0.5, 2]).translate(0, -0.25, 0), place(rock(seed + 3, [0.8, 0.5, 0.8]), [0, -0.62, 0])]), stoneMat]]));
    // Portal: arco de blocos + disco de energia (material "portal" será trocado por shader no jogo).
    const blocks = [-1, 1].flatMap((s) => [0, 1, 2].map((k) => block(seed + 10 + k * s, [0.72, 0.78, 0.8]).translate(s * 1.45, 0.4 + k * 0.8, 0)));
    for (let k = 0; k <= 6; k++) { const a = (k / 6) * Math.PI; blocks.push(place(block(seed + 30 + k, [0.76, 0.74, 0.8]).rotateZ(a), [Math.cos(a) * 1.45, 2.45 + Math.sin(a) * 1.45, 0])); }
    blocks.push(block(seed + 50, [4.2, 0.24, 1.6]).translate(0, 0.02, 0));
    const veil = merge([new CircleGeometry(1.1, 40, 0, Math.PI).translate(0, 2.45, 0), place(block(1, [2.2, 2.35, 0.01], { wear: 0 }), [0, 1.28, 0])]);
    add('portal', model('Portal', [[merge(blocks), stoneMat], [veil, std('portal', { color: 0x000000, emissive: theme.glow, emissiveIntensity: 1.2, transparent: true, opacity: 0.7 })]]));
    // Checkpoint: pilar com runa que acende.
    add('checkpoint', model('Checkpoint', [
      [merge([block(seed + 60, [1.1, 0.3, 1.1]).translate(0, 0.15, 0), block(seed + 61, [0.66, 1.5, 0.66]).translate(0, 1.05, 0), block(seed + 62, [0.9, 0.26, 0.9]).translate(0, 1.92, 0)]), stoneMat],
      [merge([place(crystal(0.17, 0.6, 0.4), [0, 2.05, 0]), ...[0, 1, 2, 3].map((k) => new TorusGeometry(0.15, 0.022, 6, 24).translate(0, 1.15, 0.34).rotateY((k * Math.PI) / 2))]), glow, 'rune']]));
    // Perigo temático
    if (world === 'ice') {
      const ice = new MeshPhysicalMaterial({ name: 'ice', color: 0xa9dcf5, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.82, clearcoat: 1, emissive: 0x0d3c57, emissiveIntensity: 0.5 });
      const cluster = Array.from({ length: 9 }, (_, k) => place(crystal(0.13 + random() * 0.17, k ? 0.7 + random() * 1.3 : 2.5, 0.35), [k ? (random() - 0.5) * 1.1 : 0, -0.1, k ? (random() - 0.5) * 1.1 : 0], [(random() - 0.5) * 0.9, 0, (random() - 0.5) * 0.9]));
      add('ice_crystals', model('IceCrystals', [[merge(cluster), ice]]));
      // Estalactite: origem no topo, pendurada para baixo.
      add('icicle', model('Icicle', [[merge([[0, 0, 0.22, 1.7], [0.25, 0.1, 0.13, 1.0], [-0.2, 0.15, 0.12, 0.8], [0.02, -0.24, 0.1, 0.6]].map(([x, z, r, h]) => boxUv(new ConeGeometry(r, h, 10, 5).rotateX(Math.PI).translate(x, -h / 2, z)))), ice]]));
    }
    const spikes = Array.from({ length: 9 }, (_, k) => place(crystal(0.12, 0.75 + random() * 0.35, 0.8, 5), [((k % 3) - 1) * 0.55, 0.05, (Math.floor(k / 3) - 1) * 0.55], [(random() - 0.5) * 0.25, 0, (random() - 0.5) * 0.25]));
    add('spikes', model('Spikes', [[merge([block(seed + 70, [1.8, 0.16, 1.8]).translate(0, 0.04, 0), ...spikes]), rockMat]]));
    add('projectile', model('Projectile', [[rock(seed + 80, [0.3, 0.27, 0.32], { detail: 4, uvScale: 1 }), rockMat], [merge([0, 1, 2].map((k) => new TorusGeometry(0.29, 0.02, 6, 20).rotateX(k * 1.1).rotateY(k * 0.8))), glow]]));
    await save(world, 'kit', kit, maps);
  }),
]);
