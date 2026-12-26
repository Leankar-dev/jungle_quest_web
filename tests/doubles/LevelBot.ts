import { type LevelLayout } from '@application/levels/LevelLayout';
import {
  covers,
  firmSurfaces,
  platformSurface,
  rampHeight,
  type Surface,
} from '@application/levels/surfaces';
import { NO_INTENT, type PlayerIntent } from '@application/ports/InputPort';
import { type LevelPlay } from '@application/systems/LevelPlay';
import { platformPosition } from '@application/systems/player/PlatformPath';

export interface Waypoint {
  readonly x: number;
  readonly z: number;
  readonly sprint?: boolean;
  /** Ao chegar, vence todos os rastejantes deste piso antes de seguir. */
  readonly clear?: boolean;
  /** Só parte quando a plataforma móvel estiver a até `reach` metros deste ponto. */
  readonly waitFor?: {
    readonly id: string;
    readonly x: number;
    readonly y: number;
    readonly z: number;
  };
}

/** Um ponto do caminho, em poucas letras: as rotas são listas longas. */
export const at = (x: number, z: number, more: Partial<Waypoint> = {}): Waypoint => ({
  x,
  z,
  ...more,
});

const STEP = 1 / 60;
const ARRIVED = 0.45;
const SECONDS_PER_WAYPOINT = 14;
const SECONDS_PER_FIGHT = 45;
/** Ao limpar um piso, procura longe; andando, só reage a quem está perto. */
const CLEAR_RADIUS = 16;
const ALERT_RADIUS = 4;
/** Já deste lado da balsa: não há o que esperar. */
const ALREADY_ACROSS = 4;
/** A lâmina corta 0,20 s depois do botão: ataca antes de o inimigo chegar. */
const SWING_DISTANCE = 2.6;
/** Correndo, o pulo cai na cabeça de quem está a esta distância. */
const STOMP_RUNUP = 2.6;
/** Metros afundados na areia que já pedem um pulo. */
const SINK_ALERT = 0.35;
const ICE_SPEED = 4.2;
const HEAD_ROOM = 2.2;

/**
 * Joga como uma pessoa que já conhece o caminho: anda até o próximo ponto e pula quando falta chão
 * à frente ou há um degrau alto. Só usa a mesma entrada que o jogador tem.
 */
export class LevelBot {
  seconds = 0;
  /** Como luta: machado ou só pulos na cabeça. */
  style: 'axe' | 'stomp' = 'axe';
  private readonly firm: readonly Surface[];

  constructor(
    private readonly layout: LevelLayout,
    private readonly play: LevelPlay,
    /** Avisa quando o jogador renasce ou volta de uma queda. */
    private readonly onReturn: (listener: () => void) => () => void,
  ) {
    this.firm = firmSurfaces(layout);
  }

  follow(waypoints: readonly Waypoint[], isOver: () => boolean): void {
    let returns = 0;
    let handled = 0;
    const cancel = this.onReturn(() => {
      returns++;
    });
    let index = 0;
    let time = 0;
    for (let waypoint = waypoints[0]; waypoint && !isOver(); waypoint = waypoints[index]) {
      const { x, y, z } = this.play.player.motor.state.position;
      if (returns !== handled) {
        // Retoma a rota do ponto já visitado mais próximo de onde voltou.
        const distances = waypoints
          .slice(0, index + 1)
          .map((point) => Math.hypot(point.x - x, point.z - z));
        index = distances.lastIndexOf(Math.min(...distances));
        handled = returns;
        time = 0;
      } else if (this.hasArrived(waypoint)) {
        if (waypoint.clear) this.fight(isOver, CLEAR_RADIUS);
        // Voltou ao checkpoint no meio da luta: ela ainda não terminou.
        if (returns === handled) index++;
        time = 0;
      } else if (time > SECONDS_PER_WAYPOINT) {
        const at = [x, y, z].map((value) => value.toFixed(2)).join(', ');
        throw new Error(
          `preso em (${at}), indo para o ponto ${String(index)} ${JSON.stringify(waypoint)}`,
        );
      } else {
        // Sobre uma balsa não há espaço para lutar.
        if (this.isOnFirmGround()) this.fight(isOver, ALERT_RADIUS);
        this.update(this.decide(waypoint));
        time += STEP;
      }
    }
    cancel();
  }

  /** Avança, golpeia e recua quando vê o aviso do bote, como quem já aprendeu a luta. */
  private fight(isOver: () => boolean, radius: number): void {
    let target: unknown = null;
    for (let time = 0; !isOver(); time += STEP) {
      const { position, grounded, velocity } = this.play.player.motor.state;
      const enemy = this.play.combat.crawlers
        .filter((crawler) => !crawler.isAway)
        .filter((crawler) => Math.abs(crawler.position.y - position.y) < 1.9)
        .map((crawler) => ({
          crawler,
          dx: crawler.position.x - position.x,
          dz: crawler.position.z - position.z,
        }))
        .map((entry) => ({ ...entry, distance: Math.hypot(entry.dx, entry.dz) }))
        .filter(({ distance }) => distance < radius)
        .sort((a, b) => a.distance - b.distance)[0];
      if (!enemy) return;
      if (enemy.crawler !== target) {
        target = enemy.crawler;
        time = 0;
      }
      if (time > SECONDS_PER_FIGHT) {
        throw new Error(`a luta contra ${enemy.crawler.id} (${enemy.crawler.state}) não termina`);
      }
      const { crawler, dx, dz, distance } = enemy;
      const threatened = crawler.state === 'windup' || crawler.state === 'lunge';
      const stomping = this.style === 'stomp';
      let push = distance < 0.2 ? 0 : 1;
      if (stomping ? grounded && distance < STOMP_RUNUP - 0.4 : threatened && distance < 2.6) {
        push = -1;
      }
      const length = Math.max(distance, 0.01);
      const move = this.toStick((dx / length) * push, (dz / length) * push);
      const ahead = this.heightAt(
        position.x + (dx / length) * push * 0.5,
        position.z + (dz / length) * push * 0.5,
      );
      const canWalk = !grounded || (ahead !== null && ahead > position.y - 0.4);
      this.update({
        ...NO_INTENT,
        move: canWalk ? move : NO_INTENT.move,
        // Solta o ataque a cada golpe; segurar também valeria.
        attack: !stomping && distance < SWING_DISTANCE,
        jump:
          this.isSinking() || (stomping && (grounded ? distance < STOMP_RUNUP : velocity.y > 0)),
      });
    }
  }

  private isOnFirmGround(): boolean {
    const { x, z } = this.play.player.motor.state.position;
    return this.firm.some((surface) => covers(surface, x, z));
  }

  private toStick(x: number, z: number): { readonly x: number; readonly y: number } {
    const { yaw } = this.play.player.camera;
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    return { x: x * cos - z * sin, y: -x * sin - z * cos };
  }

  /** Fica por este tempo, vencendo quem aparecer. */
  survive(seconds: number, isOver: () => boolean): void {
    const end = this.seconds + seconds;
    const isDone = (): boolean => isOver() || this.seconds >= end;
    while (!isDone()) {
      this.fight(isDone, 40);
      if (!isDone()) this.wait(0.1);
    }
  }

  /** Afundou a ponto de precisar pular para se soltar? */
  private isSinking(): boolean {
    const { sunk, grounded, velocity } = this.play.player.motor.state;
    return grounded ? sunk > SINK_ALERT : sunk > 0 && velocity.y > 0;
  }

  wait(seconds: number): void {
    for (let time = 0; time < seconds; time += STEP) this.update(NO_INTENT);
  }

  private update(intent: PlayerIntent): void {
    this.seconds += STEP;
    this.play.update(STEP, intent);
  }

  private hasArrived({ x, z }: Waypoint): boolean {
    const { position, grounded } = this.play.player.motor.state;
    return grounded && Math.hypot(x - position.x, z - position.z) < ARRIVED;
  }

  private decide({ x, z, sprint = false, waitFor }: Waypoint): PlayerIntent {
    const { position, velocity, grounded } = this.play.player.motor.state;
    if (waitFor && grounded && !this.isPlatformNear(waitFor)) {
      const onFirmGround = this.firm.some((s) => covers(s, position.x, position.z));
      const isAcross = Math.hypot(x - position.x, z - position.z) < ALREADY_ACROSS;
      if ((onFirmGround && !isAcross) || this.isRiding(waitFor.id)) return NO_INTENT;
    }
    const distance = Math.hypot(x - position.x, z - position.z);
    const [dirX, dirZ] = [(x - position.x) / distance, (z - position.z) / distance];
    const yaw = this.play.player.camera.yaw;
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];

    const heightAhead = this.heightAt(position.x + dirX * 0.35, position.z + dirZ * 0.35);
    const heightFurther = this.heightAt(position.x + dirX * 0.9, position.z + dirZ * 0.9);
    const isEdge = heightAhead === null || heightAhead < position.y - 0.4;
    const isWall = heightFurther !== null && heightFurther > position.y + 0.4;
    const jump = this.isSinking() || (grounded ? isEdge || isWall : velocity.y > 0);
    // Perto do alvo, no ar, solta o direcional para não passar do ponto.
    const push = distance < 0.3 ? 0 : 1;
    const [wantX, wantZ] = this.isOnIce() ? this.counterSlide(dirX, dirZ, distance) : [dirX, dirZ];
    return {
      ...NO_INTENT,
      move: { x: (wantX * cos - wantZ * sin) * push, y: (-wantX * sin - wantZ * cos) * push },
      jump,
      sprint,
    };
  }

  private isOnIce(): boolean {
    const { surface, state } = this.play.player.motor;
    return state.grounded && surface.braking < 0.5;
  }

  /** No gelo, empurra contra o que falta corrigir, e não direto para o alvo. */
  private counterSlide(dirX: number, dirZ: number, distance: number): readonly [number, number] {
    const { velocity } = this.play.player.motor.state;
    const speed = Math.min(ICE_SPEED, 1 + distance * 1.5);
    const [x, z] = [dirX * speed - velocity.x, dirZ * speed - velocity.z];
    const length = Math.max(1, Math.hypot(x, z));
    return [x / length, z / length];
  }

  private heightAt(x: number, z: number): number | null {
    // Um piso mais alto que a cabeça é teto, e não degrau.
    const ceiling = this.play.player.motor.state.position.y + HEAD_ROOM;
    const heights = this.surfaces()
      .filter((surface) => surface.y < ceiling && covers(surface, x, z))
      .map(({ y }) => y);
    const slopes = this.layout.terrain.ramps.flatMap((ramp) => rampHeight(ramp, x, z) ?? []);
    const all = [...heights, ...slopes.filter((y) => y < ceiling)];
    return all.length > 0 ? Math.max(...all) : null;
  }

  private surfaces(): readonly Surface[] {
    const moving = this.layout.platforms.flatMap((platform) =>
      platform.path
        ? [platformSurface(platform, platformPosition(platform.path, this.seconds))]
        : [],
    );
    const collapsing = this.play.world.collapsing
      .filter(({ phase }) => phase !== 'gone')
      .map(({ platform }) => platformSurface(platform, platform.position));
    return [...this.firm, ...moving, ...collapsing];
  }

  private isPlatformNear({ id, x, y, z }: NonNullable<Waypoint['waitFor']>): boolean {
    const at = this.platformAt(id);
    return Math.hypot(at.x - x, at.y - y, at.z - z) < 0.35;
  }

  private isRiding(id: string): boolean {
    const { x, z } = this.play.player.motor.state.position;
    const platform = this.layout.platforms.find((candidate) => candidate.id === id);
    return platform !== undefined && covers(platformSurface(platform, this.platformAt(id)), x, z);
  }

  private platformAt(id: string) {
    const platform = this.layout.platforms.find((candidate) => candidate.id === id);
    if (!platform?.path) throw new Error(`${id} não é uma plataforma móvel`);
    return platformPosition(platform.path, this.seconds);
  }
}
