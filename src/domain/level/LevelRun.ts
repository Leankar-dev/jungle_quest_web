import { assertCount, assertSeconds } from '@domain/shared/assert';
import { type EntityId } from '@domain/shared/ids';
import { type Vec3 } from '@domain/shared/Vec3';
import { type LevelDefinition } from './LevelDefinition';
import {
  assertObjective,
  isObjectiveMet,
  isPortalOpen,
  isTimeUp,
  type ObjectiveFacts,
} from './Objective';

export type LevelStatus = 'in_progress' | 'completed' | 'failed';

export interface Checkpoint {
  readonly id: EntityId;
  readonly position: Vec3;
}

interface RunState {
  readonly elapsedSeconds: number;
  readonly heartsLost: number;
  readonly livesLost: number;
  readonly checkpoint: Checkpoint | null;
  // Conjuntos de IDs, e não contadores: tocar duas vezes no mesmo item não conta em dobro.
  readonly fragmentIds: ReadonlySet<EntityId>;
  readonly keyIds: ReadonlySet<EntityId>;
  readonly enemyIds: ReadonlySet<EntityId>;
  readonly portalReached: boolean;
  readonly chestOpened: boolean;
  readonly bossDefeated: boolean;
}

const INITIAL_STATE: RunState = {
  elapsedSeconds: 0,
  heartsLost: 0,
  livesLost: 0,
  checkpoint: null,
  fragmentIds: new Set(),
  keyIds: new Set(),
  enemyIds: new Set(),
  portalReached: false,
  chestOpened: false,
  bossDefeated: false,
};

/** Uma tentativa de fase. Depois de concluída ou perdida, não muda mais. */
export class LevelRun {
  private constructor(
    readonly definition: LevelDefinition,
    private readonly state: RunState,
  ) {}

  static start(definition: LevelDefinition): LevelRun {
    assertObjective(definition.objective);
    return new LevelRun(definition, INITIAL_STATE);
  }

  get status(): LevelStatus {
    const { objective } = this.definition;
    if (isObjectiveMet(objective, this.facts)) return 'completed';
    return isTimeUp(objective, this.facts) ? 'failed' : 'in_progress';
  }

  get isPortalOpen(): boolean {
    return isPortalOpen(this.definition.objective, this.facts);
  }

  get elapsedSeconds(): number {
    return this.state.elapsedSeconds;
  }

  get heartsLost(): number {
    return this.state.heartsLost;
  }

  get livesLost(): number {
    return this.state.livesLost;
  }

  get checkpoint(): Checkpoint | null {
    return this.state.checkpoint;
  }

  get fragments(): number {
    return this.state.fragmentIds.size;
  }

  get keys(): number {
    return this.state.keyIds.size;
  }

  get enemiesDefeated(): number {
    return this.state.enemyIds.size;
  }

  tick(deltaSeconds: number): LevelRun {
    assertSeconds(deltaSeconds, 'Intervalo');
    return this.with({ elapsedSeconds: this.state.elapsedSeconds + deltaSeconds });
  }

  recordDamage(heartsLost: number): LevelRun {
    assertCount(heartsLost, 'Dano');
    return this.with({ heartsLost: this.state.heartsLost + heartsLost });
  }

  recordLifeLost(): LevelRun {
    return this.with({ livesLost: this.state.livesLost + 1 });
  }

  collectFragment(id: EntityId): LevelRun {
    return this.with({ fragmentIds: new Set([...this.state.fragmentIds, id]) });
  }

  collectKey(id: EntityId): LevelRun {
    return this.with({ keyIds: new Set([...this.state.keyIds, id]) });
  }

  defeatEnemy(id: EntityId): LevelRun {
    return this.with({ enemyIds: new Set([...this.state.enemyIds, id]) });
  }

  activateCheckpoint(checkpoint: Checkpoint): LevelRun {
    return this.with({ checkpoint });
  }

  reachPortal(): LevelRun {
    return this.isPortalOpen ? this.with({ portalReached: true }) : this;
  }

  openChest(): LevelRun {
    return this.with({ chestOpened: true });
  }

  defeatBoss(): LevelRun {
    return this.with({ bossDefeated: true });
  }

  private get facts(): ObjectiveFacts {
    const { elapsedSeconds, portalReached, chestOpened, bossDefeated } = this.state;
    return {
      elapsedSeconds,
      portalReached,
      chestOpened,
      bossDefeated,
      keys: this.keys,
      enemiesDefeated: this.enemiesDefeated,
    };
  }

  private with(change: Partial<RunState>): LevelRun {
    if (this.status !== 'in_progress') return this;
    return new LevelRun(this.definition, { ...this.state, ...change });
  }
}
