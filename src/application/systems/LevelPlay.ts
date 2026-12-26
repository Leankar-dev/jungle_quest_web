import { type GameEventBus } from '@application/events/GameEvent';
import {
  checkpointSpawn,
  type Hazard,
  type LevelLayout,
  type Platform,
} from '@application/levels/LevelLayout';
import { firmSurfaces, isOnFirmGround, type Surface } from '@application/levels/surfaces';
import { NO_INTENT, type PlayerIntent } from '@application/ports/InputPort';
import { type PhysicsPort } from '@application/ports/PhysicsPort';
import { type RandomSource } from '@application/ports/RandomSource';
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
import { BossFight } from './boss/BossFight';
import { type BossConfig } from './boss/bossConfig';
import { createBossFight, focusOn } from './boss/createBossFight';
import { IMPACT, toRadians } from './combat/combatConfig';
import { CombatSystem } from './combat/CombatSystem';
import { groundHeight } from './combat/perception';
import { type GameSession } from './GameSession';
import { LevelEnding } from './LevelEnding';
import { type PlatformPath, platformPosition } from './player/PlatformPath';
import { PlayerController } from './player/PlayerController';
import { MoveCues } from './player/MoveCues';
import { lerp } from './player/smoothing';
import { WorldMechanics } from './world/WorldMechanics';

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
  readonly session: Pick<GameSession, 'attempt'>;
  readonly random: RandomSource;
  /** Sem ela, o chefe é o do mundo da fase. */
  readonly bossConfig?: BossConfig;
}

/** O coração de um barril não está na lista da fase; o caso de uso só precisa do tipo. */
const DROPPED_HEART = entityId('dropped-heart');
const MIN_DIRECTION = 0.05;
/** Tempo para a animação de morte terminar. */
const DEATH_SECONDS = 2;
/** Longe da borda e de espinhos: devolver o jogador ali não pode custar outro coração. */
const SAFE_MARGIN = 0.7;
/**
 * Depois de uma queda, os comandos esperam um instante. Sem isto, quem segura o direcional anda de
 * volta para a lava antes de perceber que voltou, e perde os três corações de uma vez.
 */
const RETURN_PAUSE_SECONDS = 0.5;
const SAFE_HAZARD_DISTANCE = 2.2;

/** O que acontece dentro da fase: percebe toques e quedas, e aciona o caso de uso certo. */
export class LevelPlay {
  readonly player: PlayerController;
  readonly combat: CombatSystem;
  readonly world: WorldMechanics;
  readonly boss: BossFight | null;
  private readonly movingPlatforms: readonly (Platform & { readonly path: PlatformPath })[];
  private readonly firmSurfaces: readonly Surface[];
  /** O que fazer ao tocar cada elemento. */
  private readonly reactions: ReadonlyMap<EntityId, () => void>;
  private readonly taken = new Set<EntityId>();
  private readonly cancels: readonly (() => void)[];
  private previousSeconds = 0;
  private seconds = 0;
  private safePosition: Vec3;
  private returnPause = 0;
  private secondsToRespawn: number | null = null;
  private portalOpen: boolean;
  private checkpoint: EntityId | null = null;
  /** Caído ou comemorando: não anda até renascer. */
  private lockedPose: 'die' | 'celebrate' | null = null;
  /** De onde veio o golpe que está sendo aplicado. */
  private hitFrom: Vec3 | null = null;
  private frozen = false;
  private readonly ending: LevelEnding;
  private readonly moveCues = new MoveCues();
  /** Botões tocados durante a pausa do impacto: valem assim que o jogo voltar a andar. */
  private heldBack = { jump: false, attack: false };

  constructor(private readonly options: LevelPlayOptions) {
    const { layout, physics, events } = options;
    const { position, turnDegrees } = layout.start;
    this.player = new PlayerController(physics, PLAYER_ID, position);
    this.player.respawn(position, toRadians(turnDegrees));
    this.combat = new CombatSystem({
      layout,
      physics,
      events,
      random: options.random,
      player: this.player,
      onEnemyDefeated: (id) => {
        options.actions.defeatEnemy.execute(id);
      },
      hurtPlayer: (from) => {
        this.hurtPlayer(from);
      },
      healPlayer: () => options.actions.collectItem.execute({ kind: 'heart', id: DROPPED_HEART }),
    });
    this.world = new WorldMechanics({
      layout,
      physics,
      events,
      player: this.player,
      hurtPlayer: (from) => {
        this.hurtPlayer(from);
      },
      hurtEnemies: (from, isHit) => {
        this.combat.strikeFromAbove(from, isHit);
        this.boss?.strikeFromAbove(isHit);
      },
    });
    this.boss = createBossFight({
      layout,
      physics,
      events,
      random: options.random,
      player: this.player,
      combat: this.combat,
      world: this.world,
      config: options.bossConfig,
      hurtPlayer: (from) => {
        this.hurtPlayer(from);
      },
      impact: () => {
        this.combat.impact();
      },
      onDefeated: () => {
        options.actions.reachGoal.execute('boss');
      },
    });
    this.ending = new LevelEnding(layout, events, () => {
      this.portalOpen = true;
    });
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
        if (heartsLeft > 0) {
          if (this.hitFrom) this.knockBack(this.hitFrom);
          return;
        }
        this.lockPlayer('die');
        this.secondsToRespawn = DEATH_SECONDS;
      }),
      events.on('PlayerRespawned', ({ position: checkpoint }) => {
        this.safePosition = checkpoint ?? position;
        this.lockedPose = null;
        this.world.forgive(this.safePosition);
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
        this.ending.start();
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

  /** O instante parado do impacto. */
  get isFrozen(): boolean {
    return this.frozen;
  }

  get isInvincible(): boolean {
    return this.options.session.attempt?.vitals.isInvincible ?? false;
  }

  /** Desde que o objetivo foi cumprido; nulo antes disso. Abre a tampa do baú. */
  get secondsSinceGoal(): number | null {
    return this.ending.secondsSinceGoal;
  }

  /** A vitória já vale; falta só ver o chefe cair ou o baú abrir. */
  get isEnding(): boolean {
    return this.ending.isPlaying;
  }

  /** Item coletado: não aparece mais. */
  isTaken(id: EntityId): boolean {
    return this.taken.has(id);
  }

  /** Relógio do cenário no instante desenhado. Move as plataformas na tela. */
  secondsAt(alpha: number): number {
    return lerp(this.previousSeconds, this.seconds, alpha);
  }

  update(realSeconds: number, intent: PlayerIntent): void {
    const { physics, clock } = this.options;
    const deltaSeconds = realSeconds * this.ending.update(realSeconds);
    this.previousSeconds = this.seconds;
    this.frozen = this.combat.takeFreeze(deltaSeconds);
    if (this.frozen) {
      this.boss?.hold();
      this.player.hold(intent.look);
      this.heldBack = {
        jump: this.heldBack.jump || intent.jump,
        attack: this.heldBack.attack || intent.attack,
      };
      return;
    }
    this.seconds += deltaSeconds;
    for (const { id, path } of this.movingPlatforms) {
      physics.movePlatform(id, platformPosition(path, this.seconds));
    }
    // Antes de qualquer perigo do passo: se os dois caírem juntos, é vitória.
    if (this.lockedPose === null) this.boss?.strike();
    this.world.update(deltaSeconds, this.lockedPose === null);
    physics.step(deltaSeconds);
    const isArriving = this.boss?.isArriving ?? false;
    if (isArriving && (intent.jump || intent.attack)) this.boss?.skipArrival();
    this.returnPause = Math.max(0, this.returnPause - deltaSeconds);
    this.player.update(deltaSeconds, {
      ...(this.returnPause > 0 || isArriving ? { ...NO_INTENT, look: intent.look } : intent),
      jump: !isArriving && (intent.jump || this.heldBack.jump),
      attack: !isArriving && (intent.attack || this.heldBack.attack),
    });
    this.heldBack = { jump: false, attack: false };
    this.announceMove(deltaSeconds);
    this.updateBoss(deltaSeconds);
    this.combat.update(deltaSeconds, this.lockedPose === null);
    // A apresentação não gasta o tempo da meta.
    if (!isArriving) clock.advance(deltaSeconds);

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
      ...layout.hazards.map(
        ({ id, position }) =>
          [
            id,
            () => {
              this.hurtPlayer(position);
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
          actions.reachGoal.execute(layout.exit?.kind ?? 'portal');
        },
      ],
    ]);
  }

  private announceMove(deltaSeconds: number): void {
    const { state } = this.player.motor;
    const cue = this.moveCues.next(state, deltaSeconds);
    if (cue) this.options.events.publish({ type: 'MoveCue', cue, position: state.position });
  }

  private updateBoss(deltaSeconds: number): void {
    const { boss, player } = this;
    if (!boss) return;
    boss.update(deltaSeconds, this.lockedPose === null ? player.motor.state.position : null);
    player.camera.focus = focusOn(boss);
  }

  private hurtPlayer(from: Vec3): void {
    this.hitFrom = from;
    this.options.actions.damagePlayer.execute({ source: 'hit' });
    this.hitFrom = null;
  }

  private knockBack(from: Vec3): void {
    const { position, facing } = this.player.motor.state;
    this.options.events.publish({ type: 'CombatCue', cue: 'player_hit', position });
    const [dx, dz] = [position.x - from.x, position.z - from.z];
    const distance = Math.hypot(dx, dz);
    // Bem no centro do perigo, sai por onde entrou.
    const x = distance > MIN_DIRECTION ? dx / distance : -Math.sin(facing);
    const z = distance > MIN_DIRECTION ? dz / distance : -Math.cos(facing);
    const reach = IMPACT.knockbackDistance;
    const landing = { x: position.x + x * reach, y: position.y, z: position.z + z * reach };
    const hasGround = groundHeight(this.options.physics, landing, 0.5, 1.5) !== null;
    this.player.knockBack(hasGround ? x : 0, hasGround ? z : 0);
  }

  private rememberSafeGround(): void {
    const { position, grounded } = this.player.motor.state;
    if (!grounded || !isOnFirmGround(this.firmSurfaces, position, SAFE_MARGIN)) return;
    if (!this.world.isSafe(position)) return;
    if (this.options.layout.hazards.some((hazard) => isNear(hazard, position))) return;
    this.safePosition = position;
  }

  private checkFall(): void {
    const { layout, actions, events } = this.options;
    const hasFallen = () =>
      this.player.motor.state.position.y < layout.bounds.min.y || this.world.takenBy !== null;
    if (!hasFallen()) return;
    if (this.world.takenBy === 'lava') {
      const { position } = this.player.motor.state;
      events.publish({ type: 'WorldCue', cue: 'lava_burn', position });
    }
    actions.damagePlayer.execute({ source: 'fall' });
    // Fase já encerrada: ninguém perde coração, mas também não cai para sempre.
    if (hasFallen()) this.returnToSafeGround();
  }

  private returnToSafeGround(): void {
    this.returnPause = RETURN_PAUSE_SECONDS;
    this.world.forgive(this.safePosition);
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
