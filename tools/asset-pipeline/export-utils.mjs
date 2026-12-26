import './fbx-env.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { dedup, meshopt, prune, resample, weld } from '@gltf-transform/functions';
import { Logger } from '@gltf-transform/core';
import { EXTTextureWebP } from '@gltf-transform/extensions';
import { MeshoptEncoder } from 'meshoptimizer';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { countTriangles, io } from './gltf-utils.mjs';

export const exportGlb = async (scene, animations = []) =>
  new Uint8Array(await new GLTFExporter().parseAsync(scene, { binary: true, animations, onlyVisible: false }));

/** Liga as texturas aos materiais pelo NOME, comprime e grava. maps = { material: { color, normal, arm, ao, mask } } */
export async function saveOptimized(glb, file, maps = {}) {
  const doc = await io.readBinary(glb);
  doc.setLogger(new Logger(Logger.Verbosity.WARN));
  doc.createExtension(EXTTextureWebP).setRequired(true);
  const cache = new Map();
  const tex = (name, image) => {
    if (!cache.has(image)) cache.set(image, doc.createTexture(name).setImage(image).setMimeType('image/webp'));
    return cache.get(image);
  };
  for (const material of doc.getRoot().listMaterials()) {
    const m = maps[material.getName()];
    if (!m) continue;
    if (m.color) material.setBaseColorTexture(tex(`${material.getName()}_color`, m.color));
    if (m.normal) material.setNormalTexture(tex(`${material.getName()}_normal`, m.normal));
    if (m.arm) {
      const arm = tex(`${material.getName()}_arm`, m.arm);
      material.setMetallicRoughnessTexture(arm);
      if (m.ao !== false) material.setOcclusionTexture(arm);
    }
    if (m.mask) material.setAlphaMode('MASK').setAlphaCutoff(0.4).setDoubleSided(true);
  }
  await doc.transform(resample(), weld(), dedup(), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await fs.mkdir(path.dirname(file), { recursive: true });
  await io.write(file, doc);
  const { size } = await fs.stat(file);
  const clips = doc.getRoot().listAnimations().map((a) => a.getName());
  console.log(path.basename(file), Math.round(countTriangles(doc)), 'tris', (size / 1e6).toFixed(2), 'MB', clips.join(', '));
}
