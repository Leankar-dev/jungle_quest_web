import { type DataTexture, DataUtils, HalfFloatType, Vector3 } from 'three';

export interface Sky {
  readonly width: number;
  readonly height: number;
  /** Brilho do pixel; a linha 0 é o alto do céu. */
  readonly luminanceAt: (index: number) => number;
}

/** Média em blocos, para um pixel isolado muito claro não passar por sol. */
const BLOCKS_ACROSS = 256;

/** Direção (tamanho 1) que aponta para a região mais clara do panorama. */
export function findSunDirection({ width, height, luminanceAt }: Sky): Vector3 {
  const block = Math.max(1, Math.floor(width / BLOCKS_ACROSS));
  let brightest = -1;
  let u = 0;
  let v = 0;
  for (let top = 0; top + block <= height; top += block) {
    for (let left = 0; left + block <= width; left += block) {
      let sum = 0;
      for (let y = top; y < top + block; y++) {
        for (let x = left; x < left + block; x++) sum += luminanceAt(y * width + x);
      }
      if (sum <= brightest) continue;
      brightest = sum;
      u = (left + block / 2) / width;
      v = (top + block / 2) / height;
    }
  }
  const elevation = (0.5 - v) * Math.PI;
  const azimuth = (u - 0.5) * Math.PI * 2;
  return new Vector3(
    Math.cos(elevation) * Math.cos(azimuth),
    Math.sin(elevation),
    Math.cos(elevation) * Math.sin(azimuth),
  );
}

export function skyFromHdri(texture: DataTexture): Sky {
  const { data, width, height } = texture.image;
  if (!data) throw new Error('HDRI sem dados');
  const pixels = data as unknown as ArrayLike<number>;
  const channel = (index: number) => {
    const value = pixels[index] ?? 0;
    return texture.type === HalfFloatType ? DataUtils.fromHalfFloat(value) : value;
  };
  return {
    width,
    height,
    luminanceAt: (index) =>
      0.2126 * channel(index * 4) +
      0.7152 * channel(index * 4 + 1) +
      0.0722 * channel(index * 4 + 2),
  };
}
