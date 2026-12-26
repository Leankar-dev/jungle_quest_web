import { Mesh, MeshStandardMaterial, type Object3D } from 'three';
import { type AssetRequest } from '@infrastructure/rendering/assets/AssetLoader';
import { textureOf, type ThreeBundle } from '@infrastructure/rendering/assets/threeAssets';
import { type SurfaceTextures } from '@infrastructure/rendering/materials/terrainMaterial';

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
