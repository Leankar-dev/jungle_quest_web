import { AttemptClock } from '@application/systems/AttemptClock';
import { ActivateCheckpoint } from '@application/use-cases/ActivateCheckpoint';
import { CollectItem } from '@application/use-cases/CollectItem';
import { DamagePlayer } from '@application/use-cases/DamagePlayer';
import { DefeatEnemy } from '@application/use-cases/DefeatEnemy';
import { ReachGoal } from '@application/use-cases/ReachGoal';
import { RespawnPlayer } from '@application/use-cases/RespawnPlayer';
import { SystemRandom } from '@infrastructure/system/SystemRandom';
import { type GameServices } from './GameServices';
import { LevelWorld, type LevelWorldOptions } from './LevelWorld';

/** Liga o mundo 3D aos casos de uso. */
export function createWorld(services: GameServices, options: LevelWorldOptions): LevelWorld {
  const { events, session } = services;
  return new LevelWorld(options, {
    events,
    session,
    random: new SystemRandom(),
    clock: new AttemptClock(session),
    actions: {
      collectItem: new CollectItem(services),
      activateCheckpoint: new ActivateCheckpoint(services),
      damagePlayer: new DamagePlayer(services),
      defeatEnemy: new DefeatEnemy(services),
      reachGoal: new ReachGoal(services),
      respawnPlayer: new RespawnPlayer(services),
    },
  });
}
