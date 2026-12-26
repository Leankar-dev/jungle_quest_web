import {
  type Camera,
  HalfFloatType,
  type Object3D,
  type Scene,
  Texture,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';

/** Depois disto, a página respira: a barra de progresso anda e os cliques são ouvidos. */
const SLICE_MS = 12;

const breathe = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve);
  });

/**
 * Compila os shaders e envia as imagens à placa de vídeo aos poucos. Sem isto, tudo aconteceria
 * de uma vez no primeiro quadro, com a página congelada.
 */
export async function warmUp(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  isCancelled: () => boolean,
): Promise<void> {
  // O shader muda conforme o destino: precisa ser do mesmo tipo que o pós-processamento usa.
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
  try {
    renderer.setRenderTarget(target);
    const compiled = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    let sliceStart = performance.now();
    for (const texture of texturesOf(scene)) {
      if (isCancelled()) return;
      renderer.initTexture(texture);
      if (performance.now() - sliceStart < SLICE_MS) continue;
      await breathe();
      sliceStart = performance.now();
    }
    await compiled;
  } finally {
    target.dispose();
  }
}

function texturesOf(scene: Scene): ReadonlySet<Texture> {
  const textures = new Set<Texture>();
  scene.traverse((object: Object3D) => {
    if (!('material' in object)) return;
    for (const material of [object.material].flat()) {
      if (typeof material !== 'object' || material === null) continue;
      for (const value of Object.values(material) as unknown[]) {
        // As que nascem na placa de vídeo, como as fotos das árvores, não têm o que enviar.
        if (value instanceof Texture && !value.isRenderTargetTexture)
          textures.add(value as Texture);
      }
    }
  });
  return textures;
}
