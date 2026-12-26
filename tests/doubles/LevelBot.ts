import { type LevelLayout } from '@application/levels/LevelLayout';
import { covers, firmSurfaces, platformSurface, type Surface } from '@application/levels/surfaces';
import { NO_INTENT, type PlayerIntent } from '@application/ports/InputPort';
import { type LevelPlay } from '@application/systems/LevelPlay';
import { platformPosition } from '@application/systems/player/PlatformPath';

export interface Waypoint {
  readonly x: number;
  readonly z: number;
  readonly sprint?: boolean;
  /** Só parte quando a plataforma móvel estiver a até `reach` metros deste ponto. */
  readonly waitFor?: {
    readonly id: string;
    readonly x: number;
    readonly y: number;
    readonly z: number;
  };
}

const STEP = 1 / 60;
const ARRIVED = 0.45;
const SECONDS_PER_WAYPOINT = 14;

/**
 * Joga como uma pessoa que já conhece o caminho: anda até o próximo ponto e pula quando falta chão
 * à frente ou há um degrau alto. Só usa a mesma entrada que o jogador tem.
 */
export class LevelBot {
  seconds = 0;
  private readonly firm: readonly Surface[];

  constructor(
    private readonly layout: LevelLayout,
    private readonly play: LevelPlay,
  ) {
    this.firm = firmSurfaces(layout);
  }

  follow(waypoints: readonly Waypoint[], isOver: () => boolean): void {
    for (const [i, waypoint] of waypoints.entries()) {
      for (let time = 0; !this.hasArrived(waypoint); time += STEP) {
        if (isOver()) return;
        if (time > SECONDS_PER_WAYPOINT) {
          const { x, y, z } = this.play.player.motor.state.position;
          const at = [x, y, z].map((value) => value.toFixed(2)).join(', ');
          throw new Error(
            `preso em (${at}), indo para o ponto ${String(i)} ${JSON.stringify(waypoint)}`,
          );
        }
        this.update(this.decide(waypoint));
      }
    }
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
      if (onFirmGround || this.isRiding(waitFor.id)) return NO_INTENT;
    }
    const distance = Math.hypot(x - position.x, z - position.z);
    const [dirX, dirZ] = [(x - position.x) / distance, (z - position.z) / distance];
    const yaw = this.play.player.camera.yaw;
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];

    const heightAhead = this.heightAt(position.x + dirX * 0.35, position.z + dirZ * 0.35);
    const heightFurther = this.heightAt(position.x + dirX * 0.9, position.z + dirZ * 0.9);
    const isEdge = heightAhead === null || heightAhead < position.y - 0.4;
    const isWall = heightFurther !== null && heightFurther > position.y + 0.4;
    const jump = grounded ? isEdge || isWall : velocity.y > 0;
    // Perto do alvo, no ar, solta o direcional para não passar do ponto.
    const push = distance < 0.3 ? 0 : 1;
    return {
      ...NO_INTENT,
      move: { x: (dirX * cos - dirZ * sin) * push, y: (-dirX * sin - dirZ * cos) * push },
      jump,
      sprint,
    };
  }

  private heightAt(x: number, z: number): number | null {
    const heights = this.surfaces()
      .filter((surface) => covers(surface, x, z))
      .map(({ y }) => y);
    return heights.length > 0 ? Math.max(...heights) : null;
  }

  private surfaces(): readonly Surface[] {
    const moving = this.layout.platforms.flatMap((platform) =>
      platform.path
        ? [platformSurface(platform, platformPosition(platform.path, this.seconds))]
        : [],
    );
    return [...this.firm, ...moving];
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
