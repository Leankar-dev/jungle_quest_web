import { BloomEffect } from 'postprocessing';

/** O brilho em volta do que é muito claro. É um borrão: metade da resolução dá a mesma imagem. */
export class HalfBloom extends BloomEffect {
  constructor() {
    super({
      luminanceThreshold: 1,
      mipmapBlur: true,
      intensity: 0.45,
      radius: 0.75,
      // Um nível a menos que o padrão: partindo da metade, o alcance do brilho fica igual.
      levels: 7,
    });
  }

  override setSize(width: number, height: number): void {
    super.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
  }
}
