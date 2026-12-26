import { type EntityId } from '@domain/shared/ids';
import { vec3, type Vec3 } from '@domain/shared/Vec3';
import { AXE, CRAWLER, PLAYER_BODY } from './combatConfig';

export interface HitSphere {
  readonly center: Vec3;
  readonly radius: number;
}

/** Corpo em pé de quem pode ser atingido do alto. */
export interface UprightBody {
  readonly height: number;
  readonly radius: number;
}

/** O que caiu acertou este corpo? Cada um só é ferido uma vez por queda. */
export type EnemyHitTest = (feet: Vec3, id: EntityId, body?: UprightBody) => boolean;

const ahead = ({ x, y, z }: Vec3, facing: number, reach: number, height: number): Vec3 =>
  vec3(x + Math.sin(facing) * reach, y + height, z + Math.cos(facing) * reach);

/** As mesmas funções servem ao golpe e à vista de depuração (F3): o que se vê é o que vale. */
export const axeArea = (feet: Vec3, facing: number): HitSphere => ({
  center: ahead(feet, facing, AXE.reach, AXE.height),
  radius: AXE.radius,
});

export const lungeArea = (position: Vec3, facing: number): HitSphere => ({
  center: ahead(position, facing, CRAWLER.strikeReach, CRAWLER.centerHeight),
  radius: CRAWLER.strikeRadius,
});

export const crawlerBody = ({ x, y, z }: Vec3): HitSphere => ({
  center: vec3(x, y + CRAWLER.centerHeight, z),
  radius: CRAWLER.bodyRadius,
});

export function touches(a: HitSphere, b: HitSphere): boolean {
  const { x, y, z } = a.center;
  return Math.hypot(x - b.center.x, y - b.center.y, z - b.center.z) <= a.radius + b.radius;
}

/** Direção (tamanho 1) e quanto falta para sair de dentro de um corpo; nulo se já está fora. */
export function pushOut(feet: Vec3, center: Vec3, reach: number) {
  const [dx, dz] = [feet.x - center.x, feet.z - center.z];
  const distance = Math.hypot(dx, dz);
  if (distance >= reach) return null;
  // Exatamente no mesmo lugar, qualquer direção serve.
  const [x, z] = distance > 0 ? [dx / distance, dz / distance] : [0, 1];
  return { x, z, overlap: reach - distance };
}

/** Contra o corpo em pé do jogador: o ponto da altura dele mais próximo da esfera. */
export function touchesPlayer({ center, radius }: HitSphere, feet: Vec3): boolean {
  const top = feet.y + PLAYER_BODY.height - PLAYER_BODY.radius;
  const y = Math.min(top, Math.max(feet.y + PLAYER_BODY.radius, center.y));
  return (
    Math.hypot(center.x - feet.x, center.y - y, center.z - feet.z) <= radius + PLAYER_BODY.radius
  );
}

/** Caindo, e os pés cruzaram a parte de cima do corpo neste passo. De lado, nunca vale. */
export function isStomp(enemy: Vec3, feetBefore: Vec3, feet: Vec3, verticalSpeed: number): boolean {
  if (verticalSpeed >= 0) return false;
  const reach = CRAWLER.bodyRadius + PLAYER_BODY.radius;
  return (
    Math.hypot(feet.x - enemy.x, feet.z - enemy.z) <= reach &&
    feetBefore.y > enemy.y + CRAWLER.centerHeight &&
    feet.y <= enemy.y + CRAWLER.topHeight
  );
}
