import { type PhysicsPort } from '@application/ports/PhysicsPort';
import { type EntityId } from '@domain/shared/ids';
import { vec3, type Vec3 } from '@domain/shared/Vec3';
import { SINKING, SLIDE, type SurfaceProfile, SURFACES } from '../world/surfaceProfiles';
import { DEFAULT_MOVEMENT, type MovementConfig } from './MovementConfig';
import { lerpAngle, smoothingFactor } from './smoothing';

export interface MotorCommand {
  /** Direção no mundo (já relativa à câmera), com tamanho de 0 a 1. */
  readonly x: number;
  readonly z: number;
  readonly jump: boolean;
  readonly sprint: boolean;
}

export interface MotorState {
  readonly position: Vec3;
  readonly velocity: Vec3;
  /** Giro em torno de Y, em radianos. Zero olha para +Z, como os modelos. */
  readonly facing: number;
  readonly grounded: boolean;
  /** Vale só no passo em que o pulo começou. */
  readonly jumped: boolean;
  /** Fora do chão por mais tempo que a tolerância: um degrau não conta como queda. */
  readonly airborne: boolean;
  /** Altura do degrau vencido neste passo; zero na maioria deles. */
  readonly stepped: number;
  /** Quanto os pés afundaram na areia. A posição continua na superfície. */
  readonly sunk: number;
}

/** 6 × (1/60) não dá exatamente 0,1 no computador; sem folga, um passo se perderia. */
const ROUNDING_SLACK = 1e-9;
/** Abaixo disso, o analógico é só uma folga do controle: não gira o corpo. */
const MIN_TURN_INPUT = 0.05;
/** Disparar exige o analógico quase no fim do curso. */
const MIN_SPRINT_INPUT = 0.7;

/** Transforma intenção em movimento. Não conhece animação, câmera nem a biblioteca de física. */
export class PlayerMotor {
  config: MovementConfig = DEFAULT_MOVEMENT;
  /** O chão sob os pés. Quem conhece a fase o atualiza; no ar, vale o último. */
  surface: SurfaceProfile = SURFACES.firm;
  /** Para que lado de Z a ladeira sob os pés desce; nulo no plano. */
  downhill: 1 | -1 | null = null;

  private position: Vec3;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private facing = 0;
  private grounded = false;
  private jumped = false;
  /** Subindo por causa do botão: só então soltá-lo encurta o pulo. */
  private rising = false;
  private sprinting = false;
  private stepped = 0;
  private sunk = 0;
  private jumpHeld = false;
  private sinceGrounded = Infinity;
  private sinceJumpPressed = Infinity;
  /** Velocidade da plataforma sob os pés, herdada por quem pula dela. */
  private platformVelocity = vec3(0, 0, 0);
  /** Deslocamento extra do próximo passo, pedido por `shove`. */
  private shoveX = 0;
  private shoveZ = 0;

  constructor(
    private readonly physics: PhysicsPort,
    private readonly id: EntityId,
    spawn: Vec3,
  ) {
    this.position = spawn;
  }

  get state(): MotorState {
    return {
      position: this.position,
      velocity: vec3(this.vx, this.vy, this.vz),
      facing: this.facing,
      grounded: this.grounded,
      jumped: this.jumped,
      stepped: this.stepped,
      sunk: this.sunk,
      airborne: !this.grounded && this.sinceGrounded > this.config.coyoteSeconds + ROUNDING_SLACK,
    };
  }

  /** Afundou demais para sair sozinho. */
  get isSwallowed(): boolean {
    return this.sunk >= SINKING.maxDepth;
  }

  update(deltaSeconds: number, command: MotorCommand): void {
    this.updateJump(deltaSeconds, command.jump);
    this.steer(deltaSeconds, command);
    const dy = this.fallStep(deltaSeconds);

    const wasGrounded = this.grounded;
    const result = this.physics.moveCharacter(
      this.id,
      vec3(this.vx * deltaSeconds + this.shoveX, dy, this.vz * deltaSeconds + this.shoveZ),
    );
    this.shoveX = this.shoveZ = 0;
    this.position = result.position;
    this.stepped = result.stepped;

    for (const wall of result.walls) this.stopAgainst(wall);
    if (result.hitCeiling) this.vy = Math.min(this.vy, 0);

    this.grounded = result.grounded && this.vy <= 0;
    this.sink(deltaSeconds);
    if (this.grounded) {
      this.vy = 0;
      this.rising = false;
      this.sinceGrounded = 0;
      const { x, y, z } = result.carried;
      this.platformVelocity = vec3(x / deltaSeconds, y / deltaSeconds, z / deltaSeconds);
      return;
    }
    this.sinceGrounded += deltaSeconds;
    if (wasGrounded || this.jumped) this.inheritPlatformVelocity();
  }

  /** Renasce parado, sem levar pulo nem velocidade de antes. */
  teleport(position: Vec3, facing = 0): void {
    this.physics.placeCharacter(this.id, position);
    this.position = position;
    this.facing = facing;
    this.vx = this.vy = this.vz = 0;
    this.grounded = this.jumped = this.rising = this.sprinting = false;
    this.sinceGrounded = this.sinceJumpPressed = Infinity;
    this.stepped = this.shoveX = this.shoveZ = this.sunk = 0;
    this.surface = SURFACES.firm;
    this.downhill = null;
    this.platformVelocity = vec3(0, 0, 0);
  }

  /** Tira o corpo de dentro de outro no próximo passo, respeitando as paredes. */
  shove(dx: number, dz: number): void {
    this.shoveX += dx;
    this.shoveZ += dz;
  }

  /** Lança para o alto e, se pedido, para o lado. A altura não depende do botão de pulo. */
  launch(velocity: Vec3): void {
    this.vx = velocity.x;
    this.vy = velocity.y;
    this.vz = velocity.z;
    this.grounded = this.rising = this.sprinting = false;
    // Sem isto, a tolerância da borda permitiria um pulo extra no ar.
    this.sinceGrounded = Infinity;
  }

  /** Quica em um inimigo. Segurar o pulo leva mais alto. */
  bounce(height: number, heldHeight: number): void {
    const up = Math.sqrt(2 * this.config.gravity * (this.jumpHeld ? heldHeight : height));
    this.launch(vec3(this.vx, up, this.vz));
  }

  private updateJump(deltaSeconds: number, held: boolean): void {
    const pressed = held && !this.jumpHeld;
    this.jumpHeld = held;
    this.sinceJumpPressed = pressed ? 0 : this.sinceJumpPressed + deltaSeconds;

    const { coyoteSeconds, jumpBufferSeconds, gravity, jumpHeight } = this.config;
    const remembered = this.sinceJumpPressed <= jumpBufferSeconds + ROUNDING_SLACK;
    const nearGround = this.sinceGrounded <= coyoteSeconds + ROUNDING_SLACK;
    this.jumped = remembered && nearGround;
    if (!this.jumped) return;

    const heldBySand = (this.sunk / SINKING.maxDepth) * SINKING.jumpLoss;
    this.vy = Math.sqrt(2 * gravity * jumpHeight * (1 - heldBySand));
    this.sunk = Math.max(0, this.sunk - SINKING.escapePerJump);
    this.grounded = false;
    this.rising = true;
    // Gasta as duas tolerâncias: sem isto, o mesmo toque pularia de novo no ar.
    this.sinceGrounded = Infinity;
    this.sinceJumpPressed = Infinity;
  }

  private steer(deltaSeconds: number, { x, z, sprint }: MotorCommand): void {
    const input = Math.min(1, Math.hypot(x, z));
    // Só começa a disparar no chão; no ar, dispara quem já vinha disparando.
    if (this.grounded || !sprint) this.sprinting = sprint && input >= MIN_SPRINT_INPUT;

    const { runSpeed, sprintSpeed, turnRate } = this.config;
    const grip = this.grounded ? this.surface.speedFactor : 1;
    const topSpeed = (this.sprinting ? sprintSpeed : runSpeed) * grip;
    const dx = x * topSpeed - this.vx;
    const dz = this.slide(z * topSpeed - this.vz, deltaSeconds);
    const difference = Math.hypot(dx, dz);
    const limit = this.accelerationFor(input) * deltaSeconds;
    const fraction = difference <= limit ? 1 : limit / difference;
    this.vx += dx * fraction;
    this.vz += dz * fraction;

    if (input > MIN_TURN_INPUT) {
      const turn = smoothingFactor(turnRate, deltaSeconds);
      this.facing = lerpAngle(this.facing, Math.atan2(x, z), turn);
    }
  }

  /**
   * Na ladeira, a descida empurra e o direcional pouco segura. Devolve quanto da velocidade em Z
   * ainda falta corrigir.
   */
  private slide(wanted: number, deltaSeconds: number): number {
    if (!this.grounded || this.downhill === null) return wanted;
    const along = this.vz * this.downhill;
    if (along < SLIDE.maxSpeed) {
      this.vz += this.downhill * SLIDE.acceleration * deltaSeconds;
    }
    return wanted * this.downhill < 0 ? wanted * SLIDE.resistance : wanted;
  }

  private accelerationFor(input: number): number {
    const { groundAcceleration, groundBraking, airAcceleration, airBraking } = this.config;
    if (this.grounded) {
      const { acceleration, braking } = this.surface;
      return input > 0 ? groundAcceleration * acceleration : groundBraking * braking;
    }
    return input > 0 ? airAcceleration : airBraking;
  }

  /**
   * Quanto cair neste passo. Usa a fórmula exata da queda (com o termo ½at²) e divide o passo no
   * ponto mais alto, onde a gravidade muda. Assim a altura não depende do tamanho do passo.
   */
  private fallStep(deltaSeconds: number): number {
    // No chão, quem segura os pés é o ajuste ao chão da física. Gravidade aqui faria escorregar.
    if (this.grounded) return 0;
    const { gravity, fallGravityScale, shortJumpGravityScale, maxFallSpeed } = this.config;

    let remaining = deltaSeconds;
    let distance = 0;
    if (this.vy > 0) {
      const short = this.rising && !this.jumpHeld;
      const pull = gravity * (short ? shortJumpGravityScale : 1);
      const time = Math.min(remaining, this.vy / pull);
      distance += this.vy * time - (pull * time ** 2) / 2;
      this.vy = time < remaining ? 0 : this.vy - pull * time;
      remaining -= time;
    }
    const before = this.vy;
    if (remaining > 0) {
      this.vy = Math.max(-maxFallSpeed, before - gravity * fallGravityScale * remaining);
    }
    return distance + ((before + this.vy) / 2) * remaining;
  }

  /** Parado na areia, afunda; no ar ou em chão firme, o corpo se solta aos poucos. */
  private sink(deltaSeconds: number): void {
    const { airRelease, firmRelease, maxDepth } = SINKING;
    const { sinkSpeed } = this.surface;
    const rate = !this.grounded ? -airRelease : sinkSpeed > 0 ? sinkSpeed : -firmRelease;
    this.sunk = Math.min(maxDepth, Math.max(0, this.sunk + rate * deltaSeconds));
  }

  /** Tira só a parte da velocidade que empurra a parede: o resto desliza ao longo dela. */
  private stopAgainst(wall: Vec3): void {
    const length = Math.hypot(wall.x, wall.z);
    if (length === 0) return;
    const [nx, nz] = [wall.x / length, wall.z / length];
    const into = this.vx * nx + this.vz * nz;
    if (into >= 0) return;
    this.vx -= nx * into;
    this.vz -= nz * into;
  }

  private inheritPlatformVelocity(): void {
    this.vx += this.platformVelocity.x;
    this.vz += this.platformVelocity.z;
    if (this.jumped) this.vy += Math.max(0, this.platformVelocity.y);
    this.platformVelocity = vec3(0, 0, 0);
  }
}
