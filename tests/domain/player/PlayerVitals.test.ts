import { describe, expect, it } from 'vitest';
import { Lives } from '@domain/player/Lives';
import { PlayerVitals } from '@domain/player/PlayerVitals';

const start = () => PlayerVitals.initial();
const withoutHearts = (lives = Lives.initial()) => PlayerVitals.initial(lives).damage(3).vitals;

describe('Dano ao jogador', () => {
  it('dano comum tira 1 coração e avisa', () => {
    const { vitals, events } = start().damage();
    expect(vitals.hearts.current).toBe(2);
    expect(events).toEqual([{ type: 'PlayerHurt', heartsLost: 1, heartsLeft: 2, source: 'hit' }]);
  });

  it('dano durante a invencibilidade é ignorado', () => {
    const hurt = start().damage().vitals;
    const { vitals, events } = hurt.tick(1.1).damage();
    expect(vitals.hearts.current).toBe(2);
    expect(events).toEqual([]);
  });

  it('a invencibilidade acaba depois de 1,2 s', () => {
    const hurt = start().damage().vitals;
    expect(hurt.tick(1.19).isInvincible).toBe(true);
    expect(hurt.tick(1.2).isInvincible).toBe(false);
    expect(hurt.tick(1.2).damage().vitals.hearts.current).toBe(1);
  });

  it('dano zero não machuca nem dá invencibilidade', () => {
    const { vitals, events } = start().damage(0);
    expect(vitals.isInvincible).toBe(false);
    expect(events).toEqual([]);
  });

  it('cair no vazio ou na lava tira 1 coração mesmo durante a invencibilidade', () => {
    const { vitals, events } = start().damage().vitals.fall();
    expect(vitals.hearts.current).toBe(1);
    expect(events).toEqual([{ type: 'PlayerHurt', heartsLost: 1, heartsLeft: 1, source: 'fall' }]);
  });

  it('o tempo não pode andar para trás', () => {
    expect(() => start().tick(-1)).toThrow(RangeError);
  });
});

describe('Perda de vida', () => {
  it('ficar sem corações custa 1 vida; o dano informado é só o que havia', () => {
    const { vitals, events } = start().damage(5);
    expect(vitals.lives.count).toBe(2);
    expect(vitals.isDown).toBe(true);
    expect(events).toEqual([
      { type: 'PlayerHurt', heartsLost: 3, heartsLeft: 0, source: 'hit' },
      { type: 'LifeLost', livesLeft: 2 },
    ]);
  });

  it('caído, o jogador não perde outra vida nem se cura', () => {
    expect(withoutHearts().damage().events).toEqual([]);
    expect(withoutHearts().fall().events).toEqual([]);
    expect(withoutHearts().heal().vitals.hearts.current).toBe(0);
  });

  it('volta ao checkpoint com os corações cheios', () => {
    const respawned = withoutHearts().respawn();
    expect(respawned).toMatchObject({
      ok: true,
      value: { hearts: { current: 3 }, lives: { count: 2 }, isInvincible: false },
    });
  });

  it('quem ainda tem corações não renasce', () => {
    expect(start().respawn()).toEqual({ ok: false, error: 'still_standing' });
  });

  it('perder a última vida é fim de jogo, sem renascer', () => {
    const { vitals, events } = PlayerVitals.initial(Lives.of(1)).damage(3);
    expect(events.map((event) => event.type)).toEqual(['PlayerHurt', 'LifeLost', 'GameOver']);
    expect(vitals.isGameOver).toBe(true);
    expect(vitals.respawn()).toEqual({ ok: false, error: 'no_lives_left' });
  });
});

describe('Cura e vida extra', () => {
  it('coração coletado cura 1', () => {
    const { vitals, events } = start().damage(2).vitals.heal();
    expect(vitals.hearts.current).toBe(2);
    expect(events).toEqual([{ type: 'PlayerHealed', heartsLeft: 2 }]);
  });

  it('com corações cheios nada acontece, então o item não é consumido', () => {
    expect(start().heal().events).toEqual([]);
  });

  it('ganha vida extra até o máximo de 9', () => {
    expect(start().gainLife()).toMatchObject({
      vitals: { lives: { count: 4 } },
      events: [{ type: 'LifeGained', livesLeft: 4 }],
    });
    expect(PlayerVitals.initial(Lives.of(9)).gainLife().events).toEqual([]);
  });
});
