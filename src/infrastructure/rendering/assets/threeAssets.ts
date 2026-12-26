import {
  type AnimationClip,
  type DataTexture,
  LinearSRGBColorSpace,
  type Material,
  Mesh,
  NoColorSpace,
  type Object3D,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneWithSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { DataTexture as DataTextureClass, EquirectangularReflectionMapping, LinearFilter } from 'three';
import { type AssetBundle, AssetLoader, type AssetRequest, type OnBytes } from './AssetLoader';

export interface ModelAsset {
  readonly kind: 'model';
  readonly scene: Object3D;
  readonly animations: readonly AnimationClip[];
}
export interface HdriAsset {
  readonly kind: 'hdri';
  readonly texture: DataTexture;
}
export interface TextureAsset {
  readonly kind: 'texture';
  readonly texture: Texture;
}
export type ThreeAsset = ModelAsset | HdriAsset | TextureAsset;
export type ThreeBundle = AssetBundle<ThreeAsset>;
export type ThreeAssetLoader = AssetLoader<ThreeAsset>;

/** `urlOf` transforma um caminho de assets/ em endereço, respeitando a pasta de publicação. */
export function createAssetLoader(urlOf: (path: string) => string): ThreeAssetLoader {
  const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const hdrLoader = new HDRLoader();

  async function load(request: AssetRequest, onBytes: OnBytes): Promise<ThreeAsset> {
    const bytes = await download(urlOf(request.path), onBytes);
    switch (request.type) {
      case 'model': {
        const { scene, animations } = await gltfLoader.parseAsync(bytes, '');
        return { kind: 'model', scene, animations };
      }
      case 'hdri':
        return { kind: 'hdri', texture: parseHdri(hdrLoader, bytes) };
      case 'color':
      case 'data':
        return { kind: 'texture', texture: await parseTexture(bytes, request.type) };
    }
  }

  return new AssetLoader({
    load,
    dispose: disposeAsset,
    wait: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
  });
}

export function modelOf(bundle: ThreeBundle, path: string): ModelAsset {
  const asset = bundle.get(path);
  if (asset.kind !== 'model') throw new TypeError(`${path} não é um modelo`);
  return asset;
}

export function textureOf(bundle: ThreeBundle, path: string): Texture {
  const asset = bundle.get(path);
  if (asset.kind !== 'texture') throw new TypeError(`${path} não é uma textura`);
  return asset.texture;
}

export function hdriOf(bundle: ThreeBundle, path: string): DataTexture {
  const asset = bundle.get(path);
  if (asset.kind !== 'hdri') throw new TypeError(`${path} não é um HDRI`);
  return asset.texture;
}

/**
 * Cópia para pôr na cena. O `clone()` comum deixaria as cópias presas ao esqueleto do original.
 * Geometria e materiais continuam compartilhados: quem os libera é o AssetLoader.
 */
export function cloneModel(model: ModelAsset): Object3D {
  return cloneWithSkeleton(model.scene);
}

async function download(url: string, onBytes: OnBytes): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${String(response.status)} em ${url}`);
  const total = Number(response.headers.get('content-length') ?? 0);
  if (!response.body || total === 0) return response.arrayBuffer();

  let loaded = 0;
  const counter = new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
    transform(chunk, controller) {
      loaded += chunk.byteLength;
      onBytes(loaded, total);
      controller.enqueue(chunk);
    },
  });
  return new Response(response.body.pipeThrough(counter)).arrayBuffer();
}

function parseHdri(loader: HDRLoader, bytes: ArrayBuffer): DataTexture {
  const { data, width, height, type } = loader.parse(bytes);
  const texture = new DataTextureClass(data, width, height, undefined, type);
  texture.colorSpace = LinearSRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.flipY = true;
  texture.mapping = EquirectangularReflectionMapping;
  texture.needsUpdate = true;
  return texture;
}

async function parseTexture(bytes: ArrayBuffer, type: 'color' | 'data'): Promise<Texture> {
  // Decodifica fora da linha principal. Sem conversão de cor: relevo e aspereza não são cores.
  const image = await createImageBitmap(new Blob([bytes]), {
    imageOrientation: 'flipY',
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  });
  const texture = new Texture(image);
  texture.flipY = false;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.colorSpace = type === 'color' ? SRGBColorSpace : NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function disposeAsset(asset: ThreeAsset): void {
  if (asset.kind !== 'model') {
    disposeTexture(asset.texture);
    return;
  }
  asset.scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const mesh = object as Mesh;
    mesh.geometry.dispose();
    for (const material of materialsOf(mesh)) disposeMaterial(material);
  });
}

export function materialsOf(mesh: Mesh): readonly Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

function disposeMaterial(material: Material): void {
  for (const value of Object.values(material) as unknown[]) {
    if (value instanceof Texture) disposeTexture(value as Texture);
  }
  material.dispose();
}

function disposeTexture(texture: Texture): void {
  texture.dispose();
  // ImageBitmap guarda memória fora do JavaScript, que o coletor de lixo demora a perceber.
  if (texture.image instanceof ImageBitmap) texture.image.close();
}
