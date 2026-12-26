import { type LevelLayout } from '@application/levels/LevelLayout';
import { EventBus } from '@application/events/EventBus';
import { type GameEvent, type GameEventMap } from '@application/events/GameEvent';
import { AttemptClock } from '@application/systems/AttemptClock';
import { GameSession } from '@application/systems/GameSession';
import { GameStateMachine } from '@application/systems/GameStateMachine';
import { connectLevelFlow } from '@application/systems/LevelFlow';
import { AbandonLevel } from '@application/use-cases/AbandonLevel';
import { ActivateCheckpoint } from '@application/use-cases/ActivateCheckpoint';
import { CollectItem } from '@application/use-cases/CollectItem';
import { CompleteLevel } from '@application/use-cases/CompleteLevel';
import { DamagePlayer } from '@application/use-cases/DamagePlayer';
import { DefeatEnemy } from '@application/use-cases/DefeatEnemy';
import { FailLevel } from '@application/use-cases/FailLevel';
import { LoadProgress } from '@application/use-cases/LoadProgress';
import { ReachGoal } from '@application/use-cases/ReachGoal';
import { ResetProgress } from '@application/use-cases/ResetProgress';
import { RespawnPlayer } from '@application/use-cases/RespawnPlayer';
import { StartLevel } from '@application/use-cases/StartLevel';
import { type LevelDefinition } from '@domain/level/LevelDefinition';
import { PlayerProgress } from '@domain/progress/PlayerProgress';
import { type LevelId } from '@domain/shared/ids';
import { FakeLevelRepository } from './FakeLevelRepository';
import { FakeLevelScene } from './FakeLevelScene';
import { FakeProgressRepository } from './FakeProgressRepository';
import { testLayout } from './testLayout';

const LEVELS: readonly LevelDefinition[] = [
  { id: 'forest-1', objective: { type: 'reach_portal' }, targetSeconds: 90 },
  { id: 'forest-2', objective: { type: 'collect_keys', required: 2 }, targetSeconds: 150 },
  { id: 'forest-3', objective: { type: 'defeat_enemies', required: 2 }, targetSeconds: 150 },
  {
    id: 'forest-special',
    objective: { type: 'open_chest', timeLimitSeconds: 75 },
    targetSeconds: 55,
  },
  { id: 'forest-boss', objective: { type: 'defeat_boss' }, targetSeconds: 150 },
];

const EVENT_TYPES: readonly GameEvent['type'][] = [
  'PlayerHurt',
  'PlayerHealed',
  'LifeLost',
  'LifeGained',
  'GameOver',
  'PlayerRespawned',
  'LevelStarted',
  'FragmentCollected',
  'KeyCollected',
  'PortalOpened',
  'CheckpointActivated',
  'CombatCue',
  'WorldCue',
  'BossArrived',
  'BossFightStarted',
  'BossStunned',
  'BossHitBlocked',
  'BossHurt',
  'BossEnraged',
  'BossDefeated',
  'EnemyCounted',
  'EnemyHurt',
  'EnemyDefeated',
  'ObjectiveCompleted',
  'TimeExpired',
  'LevelCompleted',
  'LevelFailed',
  'LevelAbandoned',
  'AchievementUnlocked',
  'GameStateChanged',
  'SaveWarning',
  'SaveFailed',
  'ProgressReset',
];

/** O jogo inteiro montado com dublês, sem navegador. */
export function createTestGame(
  progress = PlayerProgress.empty(),
  repository = new FakeProgressRepository(progress),
  /** No lugar das fases mínimas de teste. */
  layouts: readonly LevelLayout[] = LEVELS.map((level) => testLayout(level)),
) {
  const errors: unknown[] = [];
  const onError = (error: unknown) => errors.push(error);
  const events = new EventBus<GameEventMap>(onError);
  const log: GameEvent[] = [];
  for (const type of EVENT_TYPES) events.on(type, (event) => log.push(event));

  const session = new GameSession(events, progress);
  const state = new GameStateMachine(events);
  const levels = new FakeLevelRepository(layouts);
  const scene = new FakeLevelScene();
  const deps = { events, session, state, levels, scene, repository };

  const game = {
    ...deps,
    log,
    errors,
    types: () => log.map((event) => event.type),
    clock: new AttemptClock(session),
    startLevel: new StartLevel(deps),
    collectItem: new CollectItem(deps),
    damagePlayer: new DamagePlayer(deps),
    activateCheckpoint: new ActivateCheckpoint(deps),
    respawnPlayer: new RespawnPlayer(deps),
    defeatEnemy: new DefeatEnemy(deps),
    reachGoal: new ReachGoal(deps),
    completeLevel: new CompleteLevel(deps),
    failLevel: new FailLevel(deps),
    abandonLevel: new AbandonLevel(deps),
    loadProgress: new LoadProgress(deps),
    resetProgress: new ResetProgress(deps),
    async play(id: LevelId) {
      if (state.current === 'boot') state.moveTo('menu');
      if (state.current === 'menu') state.moveTo('map');
      const started = await game.startLevel.execute(id);
      if (!started.ok) throw new Error(`a fase não abriu: ${started.error}`);
    },
    /** Deixa terminar o salvamento iniciado por um evento. */
    settle: () => new Promise<void>((resolve) => setTimeout(resolve, 0)),
  };
  const disconnectFlow = connectLevelFlow({
    events,
    complete: game.completeLevel,
    fail: game.failLevel,
    onError,
  });
  return { ...game, disconnectFlow };
}
