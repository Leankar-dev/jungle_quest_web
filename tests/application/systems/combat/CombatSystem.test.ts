import { describe, expect, it } from 'vitest';
import { type LevelLayout } from '@application/levels/LevelLayout';
import { NO_INTENT } from '@application/ports/InputPort';
import { type RandomSource } from '@application/ports/RandomSource';
import { type CombatCue } from '@application/events/GameEvent';
import { IMPACT } from '@application/systems/combat/combatConfig';
import { LevelPlay } from '@application/systems/LevelPlay';
import { INVINCIBILITY_SECONDS } from '@domain/player/PlayerVitals';
import { entityId } from '@domain/shared/ids';
import { vec3, type Vec3 } from '@domain/shared/Vec3';
import { buildColliders } from '@infrastructure/levels/buildColliders';
import { RapierPhysics } from '@infrastructure/physics/RapierPhysics';
import { createTestGame } from '../../../doubles/createTestGame';
import { testLayout } from '../../../doubles/testLayout';

const STEP = 1 / 60;
const ATTACK = { ...NO_INTENT, attack: true };
/** Sorteio sempre igual: 0,5 vira o rastejante para -Z, de costas para quem está em +Z. */
const fixed = (value: number): RandomSource => ({ next: () => value });

const crawler = (name: string, x: number, z: number) => ({
  id: entityId(name),
  kind: 'crawler' as const,
  position: vec3(x, 0, z),
  patrolRadius: 3,
  appearsAt: null,
});

/** Piso de 20 × 20 m com física real. O jogador começa em (0, 0, 0), olhando para -Z. */
async function open(change: Partial<LevelLayout>, random = fixed(0.5), required = 9) {
  const layout = testLayout(
    { id: 'forest-1', objective: { type: 'defeat_enemies', required }, targetSeconds: 60 },
    change,
  );
  const game = createTestGame(undefined, undefined, [layout]);
  const physics = await RapierPhysics.create();
  buildColliders(physics, layout);
  physics.step(STEP);
  const play = new LevelPlay({
    layout,
    physics,
    events: game.events,
    clock: game.clock,
    actions: game,
    session: game.session,
    random,
  });
  await game.play('forest-1');
  const cues: CombatCue[] = [];
  game.events.on('CombatCue', ({ cue }) => cues.push(cue));

  const run = (seconds: number, intent = NO_INTENT) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) play.update(STEP, intent);
  };
  /** Avança até acontecer. Devolve os segundos. */
  const until = (done: () => boolean, limit = 12, intent = NO_INTENT): number => {
    for (let i = 1; i * STEP < limit; i++) {
      play.update(STEP, intent);
      if (done()) return i * STEP;
    }
    throw new Error('não aconteceu a tempo');
  };
  const place = (position: Vec3, facing = Math.PI) => {
    play.player.motor.teleport(position, facing);
  };
  const enemy = (index = 0) => {
    const found = play.combat.crawlers[index];
    if (!found) throw new Error('sem rastejante');
    return found;
  };
  const count = (type: string) => game.types().filter((name) => name === type).length;
  const hearts = () => game.session.attempt?.vitals.hearts.current;
  return { game, physics, play, run, until, place, enemy, count, hearts, cues };
}

describe('Machado', () => {
  it('só corta entre 0,20 e 0,36 s, e um golpe tira 1 de vida uma só vez', async () => {
    const { until, run, enemy, count, cues } = await open({ enemies: [crawler('c', 0, -1.6)] });
    const seconds = until(() => count('EnemyHurt') === 1, 1, ATTACK);
    expect(seconds).toBeGreaterThanOrEqual(0.2);
    expect(seconds).toBeLessThan(0.26);
    // A tela já mostra o golpe durante a pausa.
    expect(enemy().frameAt(1).state).toBe('hurt');
    run(0.3);
    expect(count('EnemyHurt')).toBe(1);
    expect(enemy().state).toBe('hurt');
    expect(cues.filter((cue) => cue === 'swing')).toHaveLength(1);
  });

  it('o segundo golpe derrota, conta para o objetivo, e o corpo não leva mais golpes', async () => {
    const { run, count, enemy, cues } = await open(
      { enemies: [crawler('c', 0, -1.6)] },
      undefined,
      1,
    );
    run(3, ATTACK);
    expect(count('EnemyHurt')).toBe(2);
    expect(count('EnemyDefeated')).toBe(1);
    expect(count('EnemyCounted')).toBe(1);
    expect(count('ObjectiveCompleted')).toBe(1);
    expect(enemy().state).toBe('dead');
    // O tempo do estado corre: é ele que toca a queda e recolhe o corpo.
    expect(enemy().frameAt(1).secondsInState).toBeGreaterThan(1);
    expect(cues).toContain('enemy_defeated');
  });

  it('um golpe acerta dois inimigos juntos, uma vez cada um', async () => {
    const { run, game } = await open({
      enemies: [crawler('a', -0.8, -1.3), crawler('b', 0.8, -1.3)],
    });
    run(0.5, ATTACK);
    const ids = game.log.flatMap((event) => (event.type === 'EnemyHurt' ? [event.id] : []));
    expect(ids.sort()).toEqual(['a', 'b']);
  });

  it('o impacto congela tudo por 0,06 s, mas não esquece o botão apertado na pausa', async () => {
    const { until, play, count } = await open({ enemies: [crawler('c', 0, -1.6)] });
    until(() => count('EnemyHurt') === 1, 1, ATTACK);
    const before = play.secondsAt(1);
    let frozen = 0;
    play.update(STEP, { ...NO_INTENT, jump: true });
    while (play.isFrozen) {
      frozen++;
      expect(play.secondsAt(0)).toBe(before);
      expect(play.combat.crawlers[0]?.frameAt(0)).toEqual(play.combat.crawlers[0]?.frameAt(1));
      play.update(STEP, NO_INTENT);
    }
    expect(frozen * STEP).toBeCloseTo(IMPACT.freezeSeconds, 1);
    expect(play.player.motor.state.velocity.y).toBeGreaterThan(0);
  });
});

describe('Pulo na cabeça e contato', () => {
  it('cair em cima tira 1, quica e não machuca o jogador', async () => {
    const { until, place, count, play } = await open({ enemies: [crawler('c', 0, -4)] });
    place(vec3(0, 2, -4));
    until(() => count('EnemyHurt') === 1, 1);
    expect(play.player.motor.state.velocity.y).toBeGreaterThan(5);
    expect(count('PlayerHurt')).toBe(0);
  });

  it('segurar o pulo quica mais alto', async () => {
    const peak = async (jump: boolean) => {
      const { place, run, until, count, play } = await open({ enemies: [crawler('c', 0, -4)] });
      place(vec3(0, 2, -4));
      until(() => count('EnemyHurt') === 1, 1, { ...NO_INTENT, jump });
      let top = 0;
      for (let i = 0; i < 40; i++) {
        run(STEP, { ...NO_INTENT, jump });
        top = Math.max(top, play.player.motor.state.position.y);
      }
      return top;
    };
    expect(await peak(true)).toBeGreaterThan((await peak(false)) + 0.4);
  });

  it('encostar de lado não fere ninguém, mas o corpo barra a passagem', async () => {
    const { run, place, count, play, enemy } = await open({ enemies: [crawler('c', 0, -4)] });
    // De costas para o jogador e descansando, ele ainda não percebeu nada.
    place(vec3(0, 0, -2.9));
    run(0.25, { ...NO_INTENT, move: { x: 0, y: 1 } });
    expect(count('EnemyHurt') + count('PlayerHurt')).toBe(0);
    const { position } = play.player.motor.state;
    const gap = Math.hypot(position.x - enemy().position.x, position.z - enemy().position.z);
    expect(gap).toBeGreaterThan(0.6);
  });
});

describe('Bote', () => {
  // 0,999 deixa o rastejante olhando para +Z, de frente para o jogador.
  const facingPlayer = fixed(0.999);

  it('percebe, persegue, avisa e só fere 0,40 s depois do aviso', async () => {
    const { until, count, cues, enemy, hearts, play } = await open(
      { enemies: [crawler('c', 0, -6)] },
      facingPlayer,
    );
    until(() => enemy().state === 'windup');
    expect(cues).toEqual(['crawler_warning']);
    const seconds = until(() => count('PlayerHurt') === 1, 1);
    expect(seconds).toBeGreaterThanOrEqual(0.4 - STEP * 1.5);
    expect(hearts()).toBe(2);
    expect(play.isInvincible).toBe(true);
    expect(cues).toContain('player_hit');
  });

  it('empurra o jogador para longe e devolve o controle em seguida', async () => {
    const { until, run, count, play } = await open(
      { enemies: [crawler('c', 0, -4)] },
      facingPlayer,
    );
    until(() => count('PlayerHurt') === 1);
    const { z } = play.player.motor.state.position;
    run(0.3);
    expect(play.player.motor.state.position.z).toBeGreaterThan(z + 0.6);
    const { x } = play.player.motor.state.position;
    run(0.4, { ...NO_INTENT, move: { x: 1, y: 0 } });
    expect(play.player.motor.state.position.x).toBeGreaterThan(x + 0.6);
  });

  it('na beira do abismo, o golpe não joga ninguém para fora', async () => {
    const { until, run, place, count, play } = await open(
      { enemies: [crawler('c', 0, 6)] },
      facingPlayer,
    );
    place(vec3(0, 0, 9.4));
    until(() => count('PlayerHurt') === 1);
    run(1);
    expect(play.player.motor.state.position.y).toBeCloseTo(0, 1);
    expect(count('PlayerHurt')).toBe(1);
  });

  it('a invencibilidade dura 1,2 s: três atacantes juntos não somam três feridas', async () => {
    const { until, run, count, play } = await open(
      { enemies: [crawler('a', -1.5, -4), crawler('b', 0, -4), crawler('c', 1.5, -4)] },
      facingPlayer,
    );
    until(() => count('PlayerHurt') === 1);
    run(INVINCIBILITY_SECONDS - 0.1);
    expect(count('PlayerHurt')).toBe(1);
    expect(play.isInvincible).toBe(true);
  });

  it('com o jogador caído, voltam à patrulha', async () => {
    const { until, run, count, enemy } = await open(
      { enemies: [crawler('c', 0, -3)] },
      facingPlayer,
    );
    until(() => count('LifeLost') === 1, 30);
    run(1.5);
    expect(enemy().state).toBe('patrol');
  });

  it('sem ver o jogador atrás da ruína, desiste e volta para casa', async () => {
    const wall = { position: vec3(0, 0, -2), size: vec3(12, 3, 0.5), isRock: false };
    const { until, run, place, enemy } = await open(
      {
        enemies: [crawler('c', 0, -6)],
        terrain: { ...testLayout(LEVEL).terrain, walls: [wall] },
      },
      facingPlayer,
    );
    place(vec3(0, 0, -3));
    until(() => enemy().state === 'chase');
    place(vec3(0, 0, 0));
    const seconds = until(() => enemy().state === 'patrol', 8);
    expect(seconds).toBeGreaterThan(2.9);
    run(8);
    expect(Math.hypot(enemy().position.x, enemy().position.z + 6)).toBeLessThan(3.5);
  });
});

const LEVEL = { id: 'forest-1', objective: { type: 'reach_portal' }, targetSeconds: 60 } as const;

describe('Rastejantes no terreno', () => {
  it('perseguindo ou recuando, nunca caem da plataforma', async () => {
    const { run, place, enemy, physics } = await open(
      { enemies: [crawler('c', 8, -8)] },
      fixed(0.999),
    );
    // O jogador paira fora do piso, chamando o inimigo para a borda.
    for (let i = 0; i < 900; i++) {
      place(vec3(11 + Math.sin(i / 50), 0.2, -8 + Math.cos(i / 70) * 3));
      run(STEP);
      if (i % 90 === 0) enemy().hit('axe', vec3(0, 0, -8));
      const { x, y, z } = enemy().position;
      expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThan(10);
      expect(y).toBeCloseTo(0, 1);
    }
    physics.dispose();
  });

  it('dois no mesmo lugar se afastam', async () => {
    const { run, enemy } = await open({ enemies: [crawler('a', 0, -6), crawler('b', 0, -6)] });
    run(1);
    const [a, b] = [enemy(0).position, enemy(1).position];
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1.3);
  });
});

describe('Barris e projéteis', () => {
  const barrel = { id: entityId('b'), kind: 'barrel' as const, position: vec3(0, 0, -1.4) };

  it('um golpe quebra o barril, libera a passagem e às vezes deixa um coração', async () => {
    const { run, play, hearts, game, cues } = await open({ breakables: [barrel] }, fixed(0.1));
    const [state] = play.combat.barrels;
    run(0.5, { ...NO_INTENT, move: { x: 0, y: 1 } });
    expect(play.player.motor.state.position.z).toBeGreaterThan(-0.8);
    run(0.5, ATTACK);
    expect(state?.secondsBroken).not.toBeNull();
    expect(state?.hasHeart).toBe(true);
    expect(cues).toContain('barrel_broken');

    // Com a vida cheia, o coração espera.
    run(0.6, { ...NO_INTENT, move: { x: 0, y: 1 } });
    expect(play.player.motor.state.position.z).toBeLessThan(-1.4);
    expect(state?.hasHeart).toBe(true);
    game.damagePlayer.execute({ source: 'hit' });
    play.player.motor.teleport(barrel.position);
    run(0.1);
    expect(state?.hasHeart).toBe(false);
    expect(hearts()).toBe(3);
  });

  it('com azar, o barril está vazio', async () => {
    const { run, play } = await open({ breakables: [barrel] }, fixed(0.9));
    run(0.5, ATTACK);
    expect(play.combat.barrels[0]?.secondsBroken).not.toBeNull();
    expect(play.combat.barrels[0]?.hasHeart).toBe(false);
  });

  it('a pedra do lançador fere uma vez e se desfaz; quem pula escapa', async () => {
    const launcher = {
      id: entityId('l'),
      kind: 'launcher' as const,
      position: vec3(0, 0, -6),
      turnDegrees: 0,
      intervalSeconds: 2,
    };
    const { until, run, count, cues, play } = await open({ hazards: [launcher] });
    until(() => count('PlayerHurt') === 1, 4);
    run(0.1);
    expect(cues.filter((cue) => cue !== 'player_hit')).toEqual([
      'launcher_warning',
      'projectile_burst',
    ]);
    expect(play.combat.projectiles.items.some(({ active }) => active)).toBe(false);

    const jumper = await open({ hazards: [launcher] });
    jumper.until(() => {
      const stone = jumper.play.combat.projectiles.items.find(({ active }) => active);
      return stone !== undefined && stone.position.z > -2;
    });
    jumper.run(0.7, { ...NO_INTENT, jump: true });
    expect(jumper.count('PlayerHurt')).toBe(0);
  });
});
