export type DamageSource = 'hit' | 'fall';

export type PlayerEvent =
  | {
      readonly type: 'PlayerHurt';
      readonly heartsLost: number;
      readonly heartsLeft: number;
      readonly source: DamageSource;
    }
  | { readonly type: 'PlayerHealed'; readonly heartsLeft: number }
  | { readonly type: 'LifeLost'; readonly livesLeft: number }
  | { readonly type: 'LifeGained'; readonly livesLeft: number }
  | { readonly type: 'GameOver' };
