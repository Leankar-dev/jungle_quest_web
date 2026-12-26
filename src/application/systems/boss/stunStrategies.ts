/** O que acontece na luta e pode derrubar um chefe. */
export type FightMoment = 'slam_landed' | 'pillar_hit' | 'icicle_hit' | 'stone_returned';

export type StunKind = 'stuck_fists' | 'broken_pillar' | 'fallen_icicle' | 'returned_stone';

/** O que uma estratégia pode mexer no cenário. */
export interface StunArena {
  dropIcicles(): void;
}

/**
 * A única coisa que muda de um chefe para outro ao responder "o que atordoa você?". A luta avisa
 * cada momento; a estratégia diz se ele derruba. Chefe novo = outra configuração, e não outra luta.
 */
export interface StunStrategy {
  stunnedBy(moment: FightMoment): boolean;
  /** A pancada também prepara a arena. */
  onSlam?(arena: StunArena): void;
  /** A onda da pancada acertou o jogador: ele se solta. Só quem desvia ganha a abertura. */
  readonly freedByWave?: boolean;
  /** Os outros atiram pedras que só se evita. */
  readonly stoneReturns: boolean;
}

export const STUN_STRATEGIES: Readonly<Record<StunKind, StunStrategy>> = {
  // Bate com tanta força que os punhos ficam presos no chão.
  stuck_fists: {
    stunnedBy: (moment) => moment === 'slam_landed',
    freedByWave: true,
    stoneReturns: false,
  },
  // Corre em linha reta: basta haver um pilar no caminho.
  broken_pillar: { stunnedBy: (moment) => moment === 'pillar_hit', stoneReturns: false },
  // A pancada solta as estalactites, e uma precisa cair sobre ele.
  fallen_icicle: {
    stunnedBy: (moment) => moment === 'icicle_hit',
    onSlam: (arena) => {
      arena.dropIcicles();
    },
    stoneReturns: false,
  },
  returned_stone: { stunnedBy: (moment) => moment === 'stone_returned', stoneReturns: true },
};
