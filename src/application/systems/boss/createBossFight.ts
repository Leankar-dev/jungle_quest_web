import { type LevelLayout } from '@application/levels/LevelLayout';
import { type CombatSystem } from '../combat/CombatSystem';
import { type WorldMechanics } from '../world/WorldMechanics';
import { type CameraFocus } from '../player/CameraRig';
import { BOSSES, type BossConfig, type EnrageKind, ICICLES_PER_SLAM } from './bossConfig';
import { BossFight, type BossFightOptions } from './BossFight';

interface Stage extends Omit<BossFightOptions, 'config' | 'arena' | 'surroundings'> {
  readonly layout: LevelLayout;
  readonly combat: CombatSystem;
  readonly world: WorldMechanics;
  /** Sem ela, o chefe é o do mundo da fase. */
  readonly config: BossConfig | undefined;
}

/** A lava para um palmo abaixo do centro da arena. */
const LAVA_BELOW_BOSS = 0.15;
/** Quanto a câmera se vira para o chefe: na luta e, mais, quando ele chega ou cai. */
const FOCUS = { fight: 0.22, scene: 0.6, height: 2.2 } as const;

/** Liga o chefe ao cenário: os golpes extras usam mecânicas que as outras fases já têm. */
export function createBossFight({ layout, combat, world, config, ...rest }: Stage) {
  const { boss: arena } = layout;
  if (!arena) return null;
  const { position } = arena;
  const extras: Readonly<Record<EnrageKind, () => void>> = {
    summon: () => {
      combat.summon();
    },
    sandstorm: () => {
      world.startStorm(position);
    },
    ice_floor: () => {
      world.freezeFloor(position);
    },
    rising_lava: () => {
      world.raiseLava(position.y - LAVA_BELOW_BOSS, position);
    },
  };
  const fight: BossFight = new BossFight({
    ...rest,
    arena,
    config: config ?? BOSSES[layout.world],
    surroundings: {
      dropIcicles: () => {
        world.dropIcicles(fight.mover.position, ICICLES_PER_SLAM);
      },
      enrage: (kind) => {
        extras[kind]();
      },
    },
  });
  return fight;
}

export function focusOn({ mover, isArriving, isDefeated }: BossFight): CameraFocus {
  const { x, y, z } = mover.position;
  return {
    point: { x, y: y + FOCUS.height, z },
    weight: isArriving || isDefeated ? FOCUS.scene : FOCUS.fight,
  };
}
