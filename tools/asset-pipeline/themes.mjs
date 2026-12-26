import fs from 'node:fs/promises';
import path from 'node:path';
import { OUT } from './config.mjs';
/** Cor de energia (olhos, fendas, projéteis). Intensidade moderada: valores altos viram branco no tone mapping. */
export const THEMES = {
  forest: { glow: 0x2fe01a, intensity: 1.3, tint: 0xffffff },
  desert: { glow: 0xff9a08, intensity: 1.4, tint: 0xffffff },
  ice: { glow: 0x14a8ff, intensity: 1.5, tint: 0xc4e2f7 },
  volcano: { glow: 0xff3300, intensity: 1.8, tint: 0xffffff },
};
export async function pbr(world, role) {
  const read = (m) => fs.readFile(path.join(OUT, 'textures', world, `${role}_${m}.webp`));
  const small = async (m, q) => (await import('sharp')).default(await read(m)).resize(1024, 1024).webp({ quality: q }).toBuffer();
  return { color: await small('color', 80), normal: await small('normal', 86), arm: await small('arm', 78) };
}
