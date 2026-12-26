import { type GameEventBus } from '@application/events/GameEvent';
import {
  checkpointSpawn,
  type Hazard,
  type LevelLayout,
  type Platform,
} from '@application/levels/LevelLayout';
import { firmSurfaces, isOnFirmGround, type Surface } from '@application/levels/surfaces';
import { type PlayerIntent } from '@application/ports/InputPort';
import { type PhysicsPort } from '@application/ports/PhysicsPort';
import { type ActivateCheckpoint } from '@application/use-cases/ActivateCheckpoint';
import { type CollectItem } from '@application/use-cases/CollectItem';
import { type DamagePlayer } from '@application/use-cases/DamagePlayer';
import { type DefeatEnemy } from '@application/use-cases/DefeatEnemy';
import { type ReachGoal } from '@application/use-cases/ReachGoal';
import { type RespawnPlayer } from '@application/use-cases/RespawnPlayer';
import { LevelRun } from '@domain/level/LevelRun';
import { entityId, type EntityId } from '@domain/shared/ids';
import { type Vec3 } from '@domain/shared/Vec3';
import { type AttemptClock } from './AttemptClock';
import { type PlatformPath, platformPosition } from './player/PlatformPath';
import { PlayerController } from './player/PlayerController';
import { lerp } from './player/smoothing';

export const PLAYER_ID = entityId('player');
export const EXIT_ID = entityId('exit');

export interface LevelActions {
  readonly collectItem: Pick<CollectItem, 'execute'>;
  readonly activateCheckpoint: Pick<ActivateCheckpoint, 'execute'>;
  readonly damagePlayer: Pick<DamagePlayer, 'execute'>;
  readonly defeatEnemy: Pick<DefeatEnemy, 'execute'>;
  readonly reachGoal: Pick<ReachGoal, 'execute'>;
  readonly respawnPlayer: Pick<RespawnPlayer, 'execute'>;
}

export interface LevelPlayOptions {
  readonly layout: LevelLayout;
  /** Já com os colisores da fase e o personagem. */
  readonly physics: PhysicsPort;
  readonly events: GameEventBus;
  readonly clock: Pick<AttemptClock, 'advance'>;
  readonly actions: LevelActions;
}

/** Tempo para a animação de morte terminar. */
const DEATH_SECONDS = 2;
/** Longe da borda e de espinhos: devolver o jogador ali não pode custar outro coração. */
const SAFE_MARGIN = 0.7;
const SAFE_HAZARD_DISTANCE = 2.2;

/** O que acontece dentro da fase: percebe toques e quedas, e aciona o caso de uso certo. */
export class LevelPlay {
  readonly player: PlayerController;
  private readonly movingPlatforms: readonly (Platform & { readonly path: PlatformPath })[];
  private readonly firmSurfaces: readonly Surface[];
  /** O que fazer ao tocar cada elemento. */
  private readonly reactions: ReadonlyMap<EntityId, () => void>;
  private readonly taken = new Set<EntityId>();
  private readonly cancels: readonly (() => void)[];
  private previousSeconds = 0;
  private seconds = 0;
  private safePosition: Vec3;
  private secondsToRespawn: number | null = null;
  private portalOpen: boolean;
  private checkpoint: EntityId | null = null;
  /** Caído ou comemorando: não anda até renascer. */
  private lockedPose: 'die' | 'celebrate' | null = null;

  constructor(private readonly options: LevelPlayOptions) {
    const { layout, physics, events } = options;
    const { position, turnDegrees } = layout.start;
    this.player = new PlayerController(physics, PLAYER_ID, position);
    this.player.respawn(position, toRadians(turnDegrees));
    this.safePosition = position;
    this.firmSurfaces = firmSurfaces(layout);
    this.movingPlatforms = layout.platforms.flatMap((platform) =>
      platform.path ? [{ ...platform, path: platform.path }] : [],
    );
    this.portalOpen = LevelRun.start(layout).isPortalOpen;
    this.reactions = this.createReactions(layout);
    this.cancels = [
      events.on('PlayerHurt', ({ source, heartsLeft }) => {
        // Quem caiu no vazio volta ao chão antes de tudo: a animação de morte precisa ser vista.
        if (source === 'fall') this.returnToSafeGround();
        else this.player.hurt();
        if (heartsLeft > 0) return;
        this.lockPlayer('die');
        this.secondsToRespawn = DEATH_SECONDS;
      }),
      events.on('PlayerRespawned', ({ position: checkpoint }) => {
        this.safePosition = checkpoint ?? position;
        this.lockedPose = null;
        this.player.respawn(
          this.safePosition,
          checkpoint ? this.player.camera.yaw : toRadians(turnDegrees),
        );
      }),
      events.on('GameOver', () => {
        this.secondsToRespawn = null;
      }),
      events.on('PortalOpened', () => {
        this.portalOpen = true;
      }),
      events.on('CheckpointActivated', ({ checkpoint: { id } }) => {
        this.checkpoint = id;
      }),
      events.on('ObjectiveCompleted', () => {
        this.lockPlayer('celebrate');
      }),
    ];
  }

  get isPortalOpen(): boolean {
    return this.portalOpen;
  }

  get activeCheckpoint(): EntityId | null {
    return this.checkpoint;
  }

  /** Item coletado ou alvo derrotado: não aparece mais. */
  isTaken(id: EntityId): boolean {
    return this.taken.has(id);
  }

  /** Relógio do cenário no instante desenhado. Move as plataformas na tela. */
  secondsAt(alpha: number): number {
    return lerp(this.previousSeconds, this.seconds, alpha);
  }

  update(deltaSeconds: number, intent: PlayerIntent): void {
    const { physics, clock } = this.options;
    this.previousSeconds = this.seconds;
    this.seconds += deltaSeconds;
    for (const { id, path } of this.movingPlatforms) {
      physics.movePlatform(id, platformPosition(path, this.seconds));
    }
    physics.step(deltaSeconds);
    this.player.update(deltaSeconds, intent);
    clock.advance(deltaSeconds);

    for (const id of physics.sensorsTouching(PLAYER_ID)) {
      if (!this.taken.has(id)) this.reactions.get(id)?.();
    }
    this.rememberSafeGround();
    this.checkFall();
    this.countRespawn(deltaSeconds);
  }

  /** Para de escutar eventos. Sem isto, a fase anterior reagiria ao que acontece na próxima. */
  dispose(): void {
    for (const cancel of this.cancels) cancel();
  }

  private createReactions(layout: LevelLayout): ReadonlyMap<EntityId, () => void> {
    const { actions } = this.options;
    return new Map<EntityId, () => void>([
      ...layout.collectibles.map(
        (item) =>
          [
            item.id,
            () => {
              if (actions.collectItem.execute(item)) this.taken.add(item.id);
            },
          ] as const,
      ),
      ...layout.enemies.map(
        ({ id }) =>
          [
            id,
            () => {
              this.taken.add(id);
              actions.defeatEnemy.execute(id);
            },
          ] as const,
      ),
      ...layout.hazards.map(
        ({ id }) =>
          [
            id,
            () => {
              actions.damagePlayer.execute({ source: 'hit' });
            },
          ] as const,
      ),
      ...layout.checkpoints.map(
        (checkpoint) =>
          [
            checkpoint.id,
            () => {
              actions.activateCheckpoint.execute({
                id: checkpoint.id,
                position: checkpointSpawn(checkpoint),
              });
            },
          ] as const,
      ),
      [
        EXIT_ID,
        () => {
          actions.reachGoal.execute('portal');
        },
      ],
    ]);
  }

  private rememberSafeGround(): void {
    const { position, grounded } = this.player.motor.state;
    if (!grounded || !isOnFirmGround(this.firmSurfaces, position, SAFE_MARGIN)) return;
    if (this.options.layout.hazards.some((hazard) => isNear(hazard, position))) return;
    this.safePosition = position;
  }

  private checkFall(): void {
    const { layout, actions } = this.options;
    const hasFallen = () => this.player.motor.state.position.y < layout.bounds.min.y;
    if (!hasFallen()) return;
    actions.damagePlayer.execute({ source: 'fall' });
    // Fase já encerrada: ninguém perde coração, mas também não cai para sempre.
    if (hasFallen()) this.returnToSafeGround();
  }

  private returnToSafeGround(): void {
    this.player.respawn(this.safePosition, this.player.camera.yaw);
    // Voltar ao chão devolve o controle; quem já estava caído continua caído.
    if (this.lockedPose) this.player[this.lockedPose]();
  }

  private lockPlayer(pose: 'die' | 'celebrate'): void {
    this.lockedPose = pose;
    this.player[pose]();
  }

  private countRespawn(deltaSeconds: number): void {
    if (this.secondsToRespawn === null) return;
    this.secondsToRespawn -= deltaSeconds;
    if (this.secondsToRespawn > 0) return;
    this.secondsToRespawn = null;
    this.options.actions.respawnPlayer.execute();
  }
}

const isNear = ({ position }: Hazard, { x, z }: Vec3): boolean =>
  Math.hypot(position.x - x, position.z - z) < SAFE_HAZARD_DISTANCE;

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;
