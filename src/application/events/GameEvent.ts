import { type AchievementId } from '@domain/achievements/AchievementId';
import { type BossEvent } from '@domain/combat/Boss';
import { type CrawlerEvent } from '@domain/combat/Crawler';
import { type LevelResult } from '@domain/level/LevelResult';
import { type Checkpoint } from '@domain/level/LevelRun';
import { type PlayerEvent } from '@domain/player/PlayerEvent';
import { type EntityId, type LevelId } from '@domain/shared/ids';
import { type Vec3 } from '@domain/shared/Vec3';
import { type EventBus } from './EventBus';
import { type GameState } from './GameState';

export type LevelFailure = 'no_lives' | 'time_up';

/** Momentos do combate que pedem som ou partículas. Só avisa; nenhuma regra depende disto. */
export type CombatCue =
  | 'swing'
  | 'enemy_hit'
  | 'enemy_defeated'
  | 'player_hit'
  | 'crawler_warning'
  | 'launcher_warning'
  | 'projectile_burst'
  | 'barrel_broken'
  | 'boss_rise'
  | 'boss_roar'
  | 'boss_windup'
  | 'boss_slam'
  | 'boss_throw'
  | 'boss_stunned'
  | 'boss_hit'
  | 'boss_blocked'
  | 'boss_death'
  | 'stone_burst'
  | 'stone_returned'
  | 'pillar_broken'
  | 'pillar_rise';

/** Momentos do cenário que pedem som ou partículas, como os do combate. */
export type WorldCue =
  | 'wind_warning'
  | 'icicle_crack'
  | 'icicle_shatter'
  | 'platform_shake'
  | 'platform_fall'
  | 'quicksand_step'
  | 'ice_step'
  | 'lava_burn'
  | 'crawler_emerge'
  | 'floor_freeze'
  | 'lava_rise'
  | 'storm_start'
  | 'chest_open'
  | 'portal_open';

type ApplicationEvent =
  | { readonly type: 'GameStateChanged'; readonly from: GameState; readonly to: GameState }
  | { readonly type: 'LevelStarted'; readonly levelId: LevelId }
  /** Um segundo inteiro a mais no relógio da fase. */
  | { readonly type: 'ClockTicked'; readonly seconds: number }
  | { readonly type: 'FragmentCollected'; readonly id: EntityId; readonly collected: number }
  | { readonly type: 'KeyCollected'; readonly id: EntityId; readonly collected: number }
  | { readonly type: 'PortalOpened' }
  | { readonly type: 'CheckpointActivated'; readonly checkpoint: Checkpoint }
  /** `position` nula: não há checkpoint, volte ao início da fase. */
  | { readonly type: 'PlayerRespawned'; readonly position: Vec3 | null }
  | { readonly type: 'CombatCue'; readonly cue: CombatCue; readonly position: Vec3 }
  | { readonly type: 'WorldCue'; readonly cue: WorldCue; readonly position: Vec3 }
  | { readonly type: 'EnemyCounted'; readonly id: EntityId; readonly defeated: number }
  /** A apresentação começou; `BossFightStarted` avisa que acabou, vista ou pulada. */
  | { readonly type: 'BossArrived' }
  | { readonly type: 'BossFightStarted' }
  | { readonly type: 'ObjectiveCompleted' }
  | { readonly type: 'TimeExpired' }
  | { readonly type: 'LevelCompleted'; readonly result: LevelResult; readonly starsGained: number }
  | { readonly type: 'LevelFailed'; readonly levelId: LevelId; readonly reason: LevelFailure }
  | { readonly type: 'LevelAbandoned'; readonly levelId: LevelId }
  | { readonly type: 'AchievementUnlocked'; readonly id: AchievementId }
  | { readonly type: 'SaveWarning'; readonly reason: 'corrupted' | 'memory' }
  | { readonly type: 'SaveFailed'; readonly cause: unknown }
  | { readonly type: 'ProgressReset' };

export type GameEvent = PlayerEvent | CrawlerEvent | BossEvent | ApplicationEvent;

/** { PlayerHurt: dados de PlayerHurt, ... }: montado sozinho a partir da lista acima. */
export type GameEventMap = {
  [T in GameEvent['type']]: Extract<GameEvent, { readonly type: T }>;
};

export type GameEventBus = EventBus<GameEventMap>;
