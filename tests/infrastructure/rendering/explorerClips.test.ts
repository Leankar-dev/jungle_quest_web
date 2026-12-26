import { describe, expect, it } from 'vitest';
import { EXPLORER_CLIPS, timeScaleFor } from '@infrastructure/rendering/characters/explorerClips';

describe('Ritmo dos passos', () => {
  it('acelera o clipe na proporção da velocidade real', () => {
    expect(timeScaleFor(EXPLORER_CLIPS.run, 4.6)).toBeCloseTo(1.5, 1);
    expect(timeScaleFor(EXPLORER_CLIPS.walk, 1.4)).toBe(1);
  });

  it('golpes e saltos tocam sempre na velocidade original', () => {
    expect(timeScaleFor(EXPLORER_CLIPS.attack, 7)).toBe(1);
  });
});
