import { NO_INTENT, type PlayerIntent } from '@application/ports/InputPort';
import { type PhysicsPort } from '@application/ports/PhysicsPort';
import { type EntityId } from '@domain/shared/ids';
import { vec3, type Vec3 } from '@domain/shared/Vec3';
import { IMPACT } from '../combat/combatConfig';
import { between, CameraRig, type CameraView } from './CameraRig';
import { PlayerAnimation, type PlayerPose } from './PlayerAnimation';
import { PlayerMotor } from './PlayerMotor';
import { lerpAngle, smoothingFactor } from './smoothing';

/** O que a tela precisa para desenhar o explorador em um instante. */
export interface PlayerFrame {
  readonly position: Vec3;
  readonly facing: number;
  readonly speed: number;
  readonly pose: PlayerPose;
  readonly camera: CameraView;
}

/** Rapidez com que o corpo alcança a altura de um degrau. */
const STEP_SMOOTHING_RATE = 16;

/** Junta movimento, câmera e animação. Guarda os dois últimos passos para a interpolação. */
export class PlayerController {
  readonly motor: PlayerMotor;
  readonly camera: CameraRig;
  private readonly animation = new PlayerAnimation();
  private controllable = true;
  /** Empurrado por um golpe, fica um instante sem controle. */
  private secondsStunned = 0;
  /** A física vence o degrau de uma vez; o desenho parte da altura antiga e chega aos poucos. */
  private stepOffset = 0;
  private previous: PlayerFrame;
  private current: PlayerFrame;

  constructor(physics: PhysicsPort, id: EntityId, spawn: Vec3) {
    this.motor = new PlayerMotor(physics, id, spawn);
    this.camera = new CameraRig(physics, spawn);
    this.current = this.capture();
    this.previous = this.current;
  }

  get attack(): PlayerAnimation['attack'] {
    return this.animation.attack;
  }

  update(deltaSeconds: number, intent: PlayerIntent): void {
    this.previous = this.current;
    this.camera.turn(intent.look);

    // Caído ou comemorando, ainda dá para olhar em volta, mas não para andar.
    const { move, jump, sprint, attack } =
      this.controllable && this.secondsStunned <= 0 ? intent : NO_INTENT;
    this.secondsStunned -= deltaSeconds;
    const [sin, cos] = [Math.sin(this.camera.yaw), Math.cos(this.camera.yaw)];
    this.motor.update(deltaSeconds, {
      x: move.x * cos - move.y * sin,
      z: -move.x * sin - move.y * cos,
      jump,
      sprint,
    });

    const { position, velocity, airborne, jumped, stepped } = this.motor.state;
    this.stepOffset -= stepped;
    this.stepOffset *= 1 - smoothingFactor(STEP_SMOOTHING_RATE, deltaSeconds);
    const speed = Math.hypot(velocity.x, velocity.z);
    // No ar a câmera não vira: o rumo do pulo é o que a pessoa escolheu ao sair do chão.
    // Contra uma parede também não, porque o jogador não sai do lugar.
    const sideways = airborne ? 0 : move.x * Math.min(1, speed / this.motor.config.runSpeed);
    this.camera.update(deltaSeconds, position, sideways);
    this.animation.update(deltaSeconds, {
      speed,
      airborne,
      jumped,
      attack,
    });
    this.current = this.capture();
  }

  /** `alpha` vai do penúltimo passo (0) ao último (1). */
  frameAt(alpha: number): PlayerFrame {
    const { previous, current } = this;
    return {
      ...current,
      position: between(previous.position, current.position, alpha),
      facing: lerpAngle(previous.facing, current.facing, alpha),
      camera: {
        position: between(previous.camera.position, current.camera.position, alpha),
        target: between(previous.camera.target, current.camera.target, alpha),
      },
    };
  }

  /** Congelado pelo impacto: nada anda, mas a câmera não perde o movimento do mouse. */
  hold(look: PlayerIntent['look']): void {
    this.camera.turn(look);
    this.previous = this.current;
  }

  hurt(): void {
    this.animation.hurt();
    this.camera.shake(IMPACT.hurtShake);
  }

  /** Direção de tamanho 1, ou zero para só saltar no lugar. */
  knockBack(x: number, z: number): void {
    const { knockbackSpeed: speed, knockbackLift, knockbackSeconds } = IMPACT;
    this.motor.launch(vec3(x * speed, knockbackLift, z * speed));
    this.secondsStunned = knockbackSeconds;
  }

  bounce(): void {
    this.motor.bounce(IMPACT.bounceHeight, IMPACT.heldBounceHeight);
  }

  die(): void {
    this.controllable = false;
    this.animation.die();
  }

  celebrate(): void {
    this.controllable = false;
    this.animation.celebrate();
  }

  /** `cameraYaw` zero deixa a câmera olhando para -Z, atrás do jogador. */
  respawn(position: Vec3, cameraYaw = 0): void {
    this.controllable = true;
    this.secondsStunned = 0;
    this.stepOffset = 0;
    this.motor.teleport(position, cameraYaw + Math.PI);
    this.camera.snapTo(position, cameraYaw);
    this.animation.reset();
    // Sem isto, o próximo quadro desenharia um deslize da posição antiga até a nova.
    this.current = this.capture();
    this.previous = this.current;
  }

  private capture(): PlayerFrame {
    const { position, facing, velocity, sunk } = this.motor.state;
    return {
      position: vec3(position.x, position.y + this.stepOffset - sunk, position.z),
      facing,
      speed: Math.hypot(velocity.x, velocity.z),
      pose: this.animation.pose,
      camera: this.camera.view,
    };
  }
}
