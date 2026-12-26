import { type PhysicsPort } from '@application/ports/PhysicsPort';
import { vec3, type Vec3 } from '@domain/shared/Vec3';
import { CRAWLER, toRadians } from './combatConfig';

const EYE_HEIGHT = 0.5;
const CHEST_HEIGHT = 1.1;
/** Fina: ver por uma fresta ainda é ver. */
const SIGHT_RADIUS = 0.05;

/** Diferença entre dois ângulos pelo lado mais curto, de 0 a π. */
export function angleBetween(a: number, b: number): number {
  const turn = Math.PI * 2;
  return Math.abs(((((a - b + Math.PI) % turn) + turn) % turn) - Math.PI);
}

/** Ângulo de quem está em `from` e olha para `to`. Zero é +Z, como nos modelos. */
export const headingTo = (from: Vec3, to: Vec3): number => Math.atan2(to.x - from.x, to.z - from.z);

/** Enxerga se estiver perto, dentro do campo de visão e sem parede no meio. Do barato ao caro. */
export function canSee(physics: PhysicsPort, from: Vec3, facing: number, player: Vec3): boolean {
  const distance = Math.hypot(player.x - from.x, player.y - from.y, player.z - from.z);
  if (distance > CRAWLER.sightDistance) return false;
  const angle = angleBetween(facing, headingTo(from, player));
  if (angle > toRadians(CRAWLER.fieldOfViewDegrees) / 2) return false;
  const eye = vec3(from.x, from.y + EYE_HEIGHT, from.z);
  const chest = vec3(player.x, player.y + CHEST_HEIGHT, player.z);
  return physics.castSphere(eye, chest, SIGHT_RADIUS) === 1;
}

/** Altura do chão neste ponto, ou nulo se não houver chão entre `above` e `below`. */
export function groundHeight(
  physics: PhysicsPort,
  { x, y, z }: Vec3,
  above: number,
  below: number,
): number | null {
  const reach = above + below;
  const fraction = physics.castSphere(vec3(x, y + above, z), vec3(x, y - below, z), PROBE_RADIUS);
  // Zero: a sonda nasceu dentro de uma parede.
  if (fraction === 0 || fraction === 1) return null;
  return y + above - reach * fraction - PROBE_RADIUS;
}
const PROBE_RADIUS = 0.1;
