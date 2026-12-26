import { describe, expect, it } from 'vitest';
import { assetUrl } from '@main/config';

describe('assetUrl', () => {
  it('aponta para a raiz quando o jogo está na raiz do site', () => {
    expect(assetUrl('ui/logo.webp', '/')).toBe('/ui/logo.webp');
  });

  it('respeita a subpasta de publicação', () => {
    expect(assetUrl('ui/logo.webp', '/jungle-quest/')).toBe('/jungle-quest/ui/logo.webp');
  });

  it('não duplica a barra quando o caminho já começa com uma', () => {
    expect(assetUrl('/ui/logo.webp', '/')).toBe('/ui/logo.webp');
  });
});
