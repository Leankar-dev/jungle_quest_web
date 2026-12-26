import { type N8AOPostPass } from 'n8ao';
import { Material } from 'three';

/**
 * O dispose() herdado pelo n8ao 2.1.2 esquece o atlas de profundidade e os materiais dos passos
 * internos: cada troca de fase deixaria uma textura e vários shaders na placa de vídeo.
 * Quem vigia isto é tests/e2e/scene-memory.spec.ts.
 */
export function disposeOcclusion(pass: N8AOPostPass): void {
  const { depthMipAtlas } = pass;
  depthMipAtlas.target?.dispose();
  for (const part of [depthMipAtlas.quad, ...(Object.values(pass) as unknown[])]) {
    if (typeof part !== 'object' || part === null || !('material' in part)) continue;
    if (part.material instanceof Material) part.material.dispose();
  }
  pass.dispose();
}
