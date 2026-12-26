import { vec3, type Vec3 } from '@domain/shared/Vec3';
import { AXE, CRAWLER, PLAYER_BODY } from './combatConfig';

export interface HitSphere {
  readonly center: Vec3;
  readonly radius: number;
}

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
