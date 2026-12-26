import { Mesh, MeshStandardMaterial, type Object3D } from 'three';
import { type AssetRequest } from '../assets/AssetLoader';
import { textureOf, type ThreeBundle } from '../assets/threeAssets';
import { type SurfaceTextures } from './terrainMaterial';

const ANISOTROPY = 8;

/** Uma superfície são três imagens: cor, relevo e "arm" (oclusão, aspereza e metal). */
export const surfaceRequests = (path: string): AssetRequest[] => [
  { path: `${path}_color.webp`, type: 'color' },
  { path: `${path}_normal.webp`, type: 'data' },
  { path: `${path}_arm.webp`, type: 'data' },
];

export function surfaceOf(bundle: ThreeBundle, path: string): SurfaceTextures {
  return {
    color: textureOf(bundle, `${path}_color.webp`),
    normal: textureOf(bundle, `${path}_normal.webp`),
    arm: textureOf(bundle, `${path}_arm.webp`),
  };
}

export function createSurfaceMaterial({
  color,
  normal,
  arm,
}: SurfaceTextures): MeshStandardMaterial {
  for (const texture of [color, normal, arm]) texture.anisotropy = ANISOTROPY;
  return new MeshStandardMaterial({
    map: color,
    normalMap: normal,
    roughnessMap: arm,
    aoMap: arm,
    metalness: 0,
  });
}

/** Portal e runas emitem luz própria; sombra neles pareceria errada. */
export function enableShadows(root: Object3D): void {
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const { material } = object as Mesh;
    const glows = material instanceof MeshStandardMaterial && material.emissive.getHex() !== 0;
    object.castShadow = !glows;
    object.receiveShadow = !glows;
  });
}
