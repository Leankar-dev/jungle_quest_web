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

/**
 * `urlOf` transforma um caminho de assets/ em endereço, respeitando a pasta de publicação.
 * `textureLimit` é o lado máximo das texturas; nulo mantém o tamanho original.
 */
export function createAssetLoader(
  urlOf: (path: string) => string,
  textureLimit: () => number | null = () => null,
): ThreeAssetLoader {
  const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const hdrLoader = new HDRLoader();
  const inTurn = createQueue();

  async function load(request: AssetRequest, onBytes: OnBytes): Promise<ThreeAsset> {
    const bytes = await download(urlOf(request.path), onBytes);
    const limit = textureLimit();
    if (limit === null) return decode(request, bytes);
    // Um arquivo por vez: todos abertos juntos, no tamanho original, já estourariam a memória.
    return inTurn(async () => {
      const asset = await decode(request, bytes);
      await shrinkAsset(asset, limit);
      return asset;
    });
  }

  async function decode(request: AssetRequest, bytes: ArrayBuffer): Promise<ThreeAsset> {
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

/** Executa um trabalho de cada vez. A falha de um não impede os próximos. */
function createQueue(): <T>(work: () => Promise<T>) => Promise<T> {
  let last: Promise<unknown> = Promise.resolve();
  return (work) => {
    const next = last.then(work);
    last = next.catch(() => undefined);
    return next;
  };
}

async function shrinkAsset(asset: ThreeAsset, limit: number): Promise<void> {
  if (asset.kind === 'hdri') return;
  if (asset.kind === 'texture') {
    await shrinkTexture(asset.texture, limit);
    return;
  }
  const textures = new Set<Texture>();
  asset.scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    for (const material of materialsOf(object as Mesh)) {
      for (const value of Object.values(material) as unknown[]) {
        if (value instanceof Texture) textures.add(value as Texture);
      }
    }
  });
  for (const texture of textures) await shrinkTexture(texture, limit);
}

/** Troca a imagem na fonte, que várias texturas podem dividir: a segunda já a encontra pequena. */
async function shrinkTexture(texture: Texture, limit: number): Promise<void> {
  const { source } = texture;
  const original: unknown = source.data;
  if (!(original instanceof ImageBitmap)) return;
  const size = fitWithin(original, limit);
  if (!size) return;
  source.data = await createImageBitmap(original, {
    resizeWidth: size.width,
    resizeHeight: size.height,
    resizeQuality: 'high',
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  });
  // Sem isto, a memória do original só voltaria quando o coletor de lixo passasse.
  original.close();
  texture.needsUpdate = true;
}

/** O maior tamanho de mesma proporção que cabe em `limit`; nulo se a imagem já cabe. */
export function fitWithin(
  { width, height }: { readonly width: number; readonly height: number },
  limit: number,
): { readonly width: number; readonly height: number } | null {
  const scale = limit / Math.max(width, height);
  if (scale >= 1) return null;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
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
