import { type LevelLayout } from '@application/levels/LevelLayout';
import { BARREL, LAUNCHER } from '@application/systems/combat/combatConfig';
import { PILLAR } from '@application/systems/boss/bossConfig';
import { EXIT_ID, PLAYER_ID } from '@application/systems/LevelPlay';
import { vec3, type Vec3 } from '@domain/shared/Vec3';
import { type RapierPhysics } from '@infrastructure/physics/RapierPhysics';
import { colliderOf, placeDecoration } from './placeDecoration';
import { rampBox } from './rampBox';

/** Espessura do chão: maior que qualquer queda em um passo, para ninguém atravessá-lo. */
const GROUND_THICKNESS = 3;
/** Um pouco além dos braços: coletar deve ser generoso. */
const ITEM_RADIUS = 0.6;
const CHECKPOINT_RADIUS = 2.6;
/** Menor que os 1,8 m da peça: raspar nas pontas não fere. */
const HAZARD_RADIUS = 0.8;
const PORTAL_RADIUS = 0.8;
/** O baú já se abre com o jogador chegando perto. */
const CHEST = { size: vec3(1.6, 1, 0.9), reach: 1.5 };
/** Os pés do arco ficam a esta distância do centro. */
const PORTAL_PILLAR = { offset: 1.6, radius: 0.5, height: 3.4 };

type Builder = (physics: RapierPhysics, layout: LevelLayout) => void;

const above = ({ x, y, z }: Vec3, height: number): Vec3 => vec3(x, y + height, z);

/** Um construtor por tipo de elemento. Tipo novo = mais uma linha aqui. Sempre formas simples. */
const BUILDERS: Readonly<Record<string, Builder>> = {
  grounds: (physics, { terrain }) => {
    for (const { position, width, depth } of terrain.grounds) {
      physics.addSolid({
        size: vec3(width, GROUND_THICKNESS, depth),
        position: above(position, -GROUND_THICKNESS / 2),
      });
    }
  },
  ramps: (physics, { terrain }) => {
    for (const ramp of terrain.ramps) physics.addSolid(rampBox(ramp));
  },
  walls: (physics, { terrain }) => {
    for (const { position, size } of terrain.walls) {
      physics.addSolid({ size, position: above(position, size.y / 2) });
    }
  },
  platforms: (physics, { platforms }) => {
    for (const { id, position, size, path, collapses } of platforms) {
      if (path || collapses) physics.addPlatform(id, size, position, -size.y / 2);
      else physics.addSolid({ size, position: above(position, -size.y / 2) });
    }
  },
  decoration: (physics, layout) => {
    for (const placed of placeDecoration(layout)) {
      // O que está no vale nunca é tocado.
      if (placed.y < layout.bounds.min.y) continue;
      const cylinder = colliderOf(placed);
      if (cylinder) physics.addCylinder(cylinder, cylinder.radius, cylinder.height);
    }
  },
  collectibles: (physics, { collectibles }) => {
    for (const { id, position } of collectibles) {
      physics.addSensor(id, { kind: 'item', position, radius: ITEM_RADIUS });
    }
  },
  hazards: (physics, { hazards }) => {
    for (const { id, kind, position } of hazards) {
      // Quem mede a queda da estalactite é a regra dela.
      if (kind === 'icicle') continue;
      if (kind === 'launcher') {
        const { size } = LAUNCHER;
        physics.addSolid({ size: vec3(size, size, size), position: above(position, size / 2) });
        continue;
      }
      physics.addSensor(id, {
        kind: 'hazard',
        position: above(position, 0.1),
        radius: HAZARD_RADIUS,
      });
    }
  },
  breakables: (physics, { breakables }) => {
    for (const { id, position } of breakables) {
      physics.addCylinder(position, BARREL.radius, BARREL.height, id);
    }
  },
  checkpoints: (physics, { checkpoints }) => {
    for (const { id, position } of checkpoints) {
      physics.addCylinder(position, 0.5, 2.1);
      physics.addSensor(id, {
        kind: 'item',
        position: above(position, 1),
        radius: CHECKPOINT_RADIUS,
      });
    }
  },
  exit: (physics, { exit }) => {
    if (!exit) return;
    const { kind, position, turnDegrees } = exit;
    if (kind === 'chest') {
      const { size, reach } = CHEST;
      physics.addSolid({ size, position: above(position, size.y / 2) });
      physics.addSensor(EXIT_ID, { kind: 'item', position: above(position, 0.8), radius: reach });
      return;
    }
    const turn = (turnDegrees * Math.PI) / 180;
    for (const side of [-1, 1]) {
      const offset = side * PORTAL_PILLAR.offset;
      const foot = vec3(
        position.x + Math.cos(turn) * offset,
        position.y,
        position.z - Math.sin(turn) * offset,
      );
      physics.addCylinder(foot, PORTAL_PILLAR.radius, PORTAL_PILLAR.height);
    }
    physics.addSensor(EXIT_ID, {
      kind: 'item',
      position: above(position, 1.1),
      radius: PORTAL_RADIUS,
    });
  },
  pillars: (physics, { boss }) => {
    const { size, height } = PILLAR;
    // Plataformas, e não paredes: elas somem ao quebrar e voltam no mesmo lugar.
    for (const { id, position } of boss?.pillars ?? []) {
      physics.addPlatform(id, vec3(size, height, size), position, height / 2);
    }
  },
};

export function buildColliders(physics: RapierPhysics, layout: LevelLayout): void {
  for (const build of Object.values(BUILDERS)) build(physics, layout);
  physics.addCharacter(PLAYER_ID, layout.start.position);
}
