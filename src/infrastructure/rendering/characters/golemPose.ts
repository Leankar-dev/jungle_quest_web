import { ATTACK_SECONDS, BOSS } from '@application/systems/boss/bossConfig';
import { type BossFrame } from '@application/systems/boss/BossMover';

export type GolemClip =
  'idle' | 'walk' | 'attack_slam' | 'attack_throw' | 'roar' | 'hit' | 'stunned' | 'death';

export interface GolemPose {
  readonly clip: GolemClip;
  /** Instante exato do clipe; nulo deixa o clipe correr sozinho. */
  readonly time: number | null;
  readonly timeScale: number;
}

/** Velocidade para a qual os passos de `walk` foram feitos. */
const WALK_NATURAL_SPEED = 1.5;
const MOVING_SPEED = 0.2;
/** Raspando os pés antes da investida, e correndo. */
const STOMP_SCALE = 2.2;
const RUN_SCALE = 3.2;
const HIT_SECONDS = 0.45;

/** Traduz o estado em animação. A simulação manda no instante: o punho bate quando a onda nasce. */
export function golemPose(frame: BossFrame, secondsSinceHit: number): GolemPose {
  const { phase, secondsInPhase, attack, speed } = frame;
  const at = (clip: GolemClip, time: number): GolemPose => ({ clip, time, timeScale: 0 });
  const loop = (clip: GolemClip, timeScale = 1): GolemPose => ({ clip, time: null, timeScale });
  switch (phase) {
    case 'arriving':
      return secondsInPhase < BOSS.riseSeconds
        ? loop('idle')
        : at('roar', secondsInPhase - BOSS.riseSeconds);
    case 'enraging':
      return at('roar', secondsInPhase);
    case 'defeated':
      return at('death', secondsInPhase);
    case 'stunned':
      return secondsSinceHit < HIT_SECONDS ? at('hit', secondsSinceHit) : loop('stunned');
    case 'walking':
      return speed < MOVING_SPEED ? loop('idle') : loop('walk', speed / WALK_NATURAL_SPEED);
    case 'warning':
    case 'attacking':
    case 'recovering':
      break;
  }
  if (attack === null) return loop('idle');
  if (attack === 'charge') {
    if (phase === 'recovering') return loop('idle');
    return loop('walk', phase === 'warning' ? STOMP_SCALE : RUN_SCALE);
  }
  const clip = attack === 'slam' ? 'attack_slam' : 'attack_throw';
  const before = phase === 'warning' ? 0 : ATTACK_SECONDS[attack].warning;
  return at(clip, before + secondsInPhase);
}
