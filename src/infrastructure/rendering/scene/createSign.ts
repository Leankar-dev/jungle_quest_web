import { CanvasTexture, Sprite, SpriteMaterial, SRGBColorSpace } from 'three';

const FONT_PIXELS = 64;
const PADDING = 28;
const PIXELS_PER_METER = 170;

/** Placa de texto que está sempre de frente para a câmera. */
export function createSign(text: string): {
  readonly sprite: Sprite;
  readonly dispose: () => void;
} {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D indisponível');
  const font = `600 ${String(FONT_PIXELS)}px sans-serif`;
  context.font = font;
  canvas.width = Math.ceil(context.measureText(text).width) + PADDING * 2;
  canvas.height = FONT_PIXELS + PADDING * 2;

  // Mudar o tamanho do canvas apaga a configuração do texto.
  context.font = font;
  context.fillStyle = 'rgb(15 31 23 / 85%)';
  context.beginPath();
  context.roundRect(0, 0, canvas.width, canvas.height, PADDING);
  context.fill();
  context.fillStyle = '#f6efd9';
  context.textBaseline = 'middle';
  context.fillText(text, PADDING, canvas.height / 2);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const material = new SpriteMaterial({ map: texture });
  const sprite = new Sprite(material);
  sprite.scale.set(canvas.width / PIXELS_PER_METER, canvas.height / PIXELS_PER_METER, 1);
  return {
    sprite,
    dispose: () => {
      sprite.removeFromParent();
      texture.dispose();
      material.dispose();
    },
  };
}
