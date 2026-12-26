import { Mesh, PlaneGeometry, type Scene, type Texture } from 'three';
import { applyLayers, type SurfaceLayers } from '../materials/surfaceLayers';
import { createTerrainMaterial, type SurfaceTextures } from '../materials/terrainMaterial';

export interface TerrainOptions {
  readonly size: number;
  readonly center?: { readonly x: number; readonly z: number };
  readonly segments: number;
  readonly heightAt: (x: number, z: number) => number;
  readonly tileMeters: number;
  readonly ground: SurfaceTextures;
  readonly rock: SurfaceTextures;
  readonly noise: Texture;
  readonly layers?: SurfaceLayers;
}

export class Terrain {
  private readonly mesh: Mesh;

  constructor(scene: Scene, options: TerrainOptions) {
    const { size, segments, heightAt, tileMeters, center = { x: 0, z: 0 } } = options;
    const geometry = new PlaneGeometry(size, size, segments, segments);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(center.x, 0, center.z);
    const position = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < position.count; i++) {
      const [x, z] = [position.getX(i), position.getZ(i)];
      position.setY(i, heightAt(x, z));
      uv.setXY(i, x / tileMeters, -z / tileMeters);
    }
    geometry.computeVertexNormals();

    const material = createTerrainMaterial(options.ground, options.rock, options.noise);
    applyLayers(material, options.layers ?? {});
    this.mesh = new Mesh(geometry, material);
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    for (const material of [this.mesh.material].flat()) material.dispose();
  }
}
