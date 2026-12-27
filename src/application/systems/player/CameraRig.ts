import { type PhysicsPort } from '@application/ports/PhysicsPort';
import { vec3, type Vec3 } from '@domain/shared/Vec3';
import { CameraShake } from './CameraShake';
import { lerp, lerpAngle, smoothingFactor } from './smoothing';

export interface CameraConfig {
  readonly distance: number;
  /** Altura do ponto observado, a partir dos pés. */
  readonly height: number;
  /** Rapidez com que a câmera alcança o jogador. */
  readonly followRate: number;
  /** Mais lenta na vertical: um pulo não sacode a tela inteira. */
  readonly verticalFollowRate: number;
  readonly sensitivity: number;
  readonly invertY: boolean;
  /** O tremor incomoda algumas pessoas: precisa poder ser desligado. */
  readonly shakeEnabled: boolean;
  /** Virar aos poucos para onde o jogador anda, sem ninguém mexer na câmera. */
  readonly followsTurns: boolean;
}

export const DEFAULT_CAMERA: CameraConfig = {
  distance: 4.8,
  height: 1.5,
  followRate: 14,
  verticalFollowRate: 7,
  sensitivity: 1,
  invertY: false,
  shakeEnabled: true,
  followsTurns: true,
};

export interface CameraView {
  readonly position: Vec3;
  readonly target: Vec3;
}

/** Algo que precisa caber na tela junto com o jogador: o chefe. */
export interface CameraFocus {
  readonly point: Vec3;
  /** De 0 (só o jogador) a 1 (só o ponto): para onde a câmera aponta entre os dois. */
  readonly weight: number;
}

const FOCUS = {
  /** Rapidez com que o enquadramento entra e sai. */
  rate: 2.5,
  /** Recua um pouco para cada metro entre os dois, a partir de `near`. */
  near: 3,
  metersPerMeter: 0.24,
  maxExtraDistance: 3,
  /** Sem ninguém mexendo na câmera por este tempo, ela se vira sozinha para o chefe. */
  assistAfterSeconds: 0.7,
  assistRate: 1.8,
} as const;

const FOLLOW_TURN = {
  /** Andando só para o lado: uns 50° por segundo. Mais que isso enjoa e atrapalha a mira do pulo. */
  radiansPerSecond: 0.9,
  /** Rapidez com que o giro começa e termina. */
  rate: 5,
  /** Quem acabou de escolher para onde olhar não quer a câmera saindo dali. */
  afterSeconds: 1,
} as const;

/** Menor que o corpo do jogador: partindo de dentro dele, a esfera nunca começa numa parede. */
const COLLISION_RADIUS = 0.25;
const HEAD_HEIGHT = 1.4;
/** Aproximar é imediato, para não atravessar; afastar é suave, para não dar um salto. */
const RETREAT_RATE = 5;
/** Em radianos: pouco abaixo do horizonte até quase por cima. */
const MIN_PITCH = -0.35;
const MAX_PITCH = 1.25;
const INITIAL_PITCH = 0.28;
const MIN_FOCUS_WEIGHT = 0.001;

export class CameraRig {
  config: CameraConfig = DEFAULT_CAMERA;
  focus: CameraFocus | null = null;

  private yawAngle = 0;
  private pitch = INITIAL_PITCH;
  private followed: Vec3;
  private distance = DEFAULT_CAMERA.distance;
  private current: CameraView;
  private readonly shaking = new CameraShake();
  /** O enquadramento atual, que alcança o de `focus` aos poucos. */
  private framed: CameraFocus | null = null;
  private sinceTurned = Infinity;
  /** Giro atual por acompanhar o jogador, em radianos por segundo. */
  private turnSpeed = 0;

  constructor(
    private readonly physics: PhysicsPort,
    player: Vec3,
  ) {
    this.followed = player;
    this.current = this.place(player);
  }

  /** Zero olha para -Z. Aumenta para a esquerda. */
  get yaw(): number {
    return this.yawAngle;
  }

  get view(): CameraView {
    return this.current;
  }

  turn(look: { readonly x: number; readonly y: number }): void {
    const { sensitivity, invertY } = this.config;
    if (look.x !== 0 || look.y !== 0) this.sinceTurned = 0;
    this.yawAngle -= look.x * sensitivity;
    const upward = look.y * sensitivity * (invertY ? -1 : 1);
    // Olhar para cima é descer a câmera.
    this.pitch = Math.min(MAX_PITCH, Math.max(MIN_PITCH, this.pitch - upward));
  }

  /** `strength` de 0 a 1. */
  shake(strength: number): void {
    if (this.config.shakeEnabled) this.shaking.add(strength);
  }

  /** `sideways` vai de -1 (andando para a esquerda da tela) a 1 (para a direita). */
  update(deltaSeconds: number, player: Vec3, sideways = 0): void {
    this.followTurn(deltaSeconds, sideways);
    const { followRate, verticalFollowRate, distance } = this.config;
    const horizontal = smoothingFactor(followRate, deltaSeconds);
    this.followed = vec3(
      lerp(this.followed.x, player.x, horizontal),
      lerp(this.followed.y, player.y, smoothingFactor(verticalFollowRate, deltaSeconds)),
      lerp(this.followed.z, player.z, horizontal),
    );
    const wanted = distance + this.frame(deltaSeconds, player);
    this.distance = lerp(this.distance, wanted, smoothingFactor(RETREAT_RATE, deltaSeconds));
    const { position, target } = this.place(player);
    const shake = this.shaking.next(deltaSeconds);
    this.current = shake
      ? { position: plus(position, shake), target: plus(target, shake) }
      : { position, target };
  }

  /** Sem atraso: ao renascer, a câmera não atravessa a fase inteira. */
  snapTo(player: Vec3, yaw = 0): void {
    this.followed = player;
    this.yawAngle = yaw;
    this.pitch = INITIAL_PITCH;
    this.turnSpeed = 0;
    this.distance = this.config.distance;
    this.shaking.stop();
    this.current = this.place(player);
  }

  private place(player: Vec3): CameraView {
    const head = vec3(player.x, player.y + HEAD_HEIGHT, player.z);
    const { x, y, z } = this.followed;
    // O ponto observado se atrasa e poderia ficar dentro de um bloco: confere também esse trecho.
    const target = this.advance(head, this.aim(vec3(x, y + this.config.height, z)));

    const flat = Math.cos(this.pitch) * this.distance;
    const wanted = vec3(
      target.x + Math.sin(this.yawAngle) * flat,
      target.y + Math.sin(this.pitch) * this.distance,
      target.z + Math.cos(this.yawAngle) * flat,
    );
    const reach = this.physics.castSphere(target, wanted, COLLISION_RADIUS);
    this.distance *= reach;
    return { target, position: between(target, wanted, reach) };
  }

  private followTurn(deltaSeconds: number, sideways: number): void {
    // Diante de um chefe, quem manda é o enquadramento dele.
    const free = !this.focus && this.sinceTurned > FOLLOW_TURN.afterSeconds;
    const wanted = this.config.followsTurns && free ? sideways * FOLLOW_TURN.radiansPerSecond : 0;
    const eased = smoothingFactor(FOLLOW_TURN.rate, deltaSeconds);
    this.turnSpeed = lerp(this.turnSpeed, wanted, eased);
    this.yawAngle -= this.turnSpeed * deltaSeconds;
  }

  /** Vira para o chefe e devolve quanto recuar para os dois caberem. */
  private frame(deltaSeconds: number, player: Vec3): number {
    this.sinceTurned += deltaSeconds;
    const { focus, framed } = this;
    const weight = lerp(
      framed?.weight ?? 0,
      focus?.weight ?? 0,
      smoothingFactor(FOCUS.rate, deltaSeconds),
    );
    const point = focus?.point ?? framed?.point;
    if (!point || weight < MIN_FOCUS_WEIGHT) {
      this.framed = null;
      return 0;
    }
    this.framed = { point, weight };
    if (!focus) return 0;
    if (this.sinceTurned > FOCUS.assistAfterSeconds) {
      const facing = Math.atan2(player.x - point.x, player.z - point.z);
      const turn = smoothingFactor(FOCUS.assistRate, deltaSeconds);
      this.yawAngle = lerpAngle(this.yawAngle, facing, turn);
    }
    const apart = Math.hypot(player.x - point.x, player.z - point.z);
    const extra = (apart - FOCUS.near) * FOCUS.metersPerMeter;
    return Math.min(FOCUS.maxExtraDistance, Math.max(0, extra));
  }

  private aim(player: Vec3): Vec3 {
    return this.framed ? between(player, this.framed.point, this.framed.weight) : player;
  }

  private advance(from: Vec3, to: Vec3): Vec3 {
    return between(from, to, this.physics.castSphere(from, to, COLLISION_RADIUS));
  }
}

const plus = (a: Vec3, b: Vec3): Vec3 => vec3(a.x + b.x, a.y + b.y, a.z + b.z);

export const between = (from: Vec3, to: Vec3, fraction: number): Vec3 =>
  vec3(lerp(from.x, to.x, fraction), lerp(from.y, to.y, fraction), lerp(from.z, to.z, fraction));
