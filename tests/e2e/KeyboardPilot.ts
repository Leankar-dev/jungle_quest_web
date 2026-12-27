import { type Page } from '@playwright/test';
import { type LevelLayout } from '@application/levels/LevelLayout';
import { covers, firmSurfaces, type Surface } from '@application/levels/surfaces';
import { type GameProbe } from '@main/game/testMode';
import { type Waypoint } from '../doubles/LevelBot';

type Player = NonNullable<GameProbe['player']>;

const ARRIVED = 0.7;
const HEAD_ROOM = 2.2;
/** Ninguém anda isto entre duas leituras: o jogo é que mudou o explorador de lugar. */
const RETURN_JUMP = 3;
/** Distâncias à frente em que procura uma beirada e um degrau. */
const EDGE_AHEAD = 0.5;
const WALL_AHEAD = 1.1;
/** Do norte da câmera, em sentido horário, a cada 45°. */
const DIRECTIONS: readonly (readonly string[])[] = [
  ['KeyW'],
  ['KeyW', 'KeyD'],
  ['KeyD'],
  ['KeyS', 'KeyD'],
  ['KeyS'],
  ['KeyS', 'KeyA'],
  ['KeyA'],
  ['KeyW', 'KeyA'],
];

/**
 * Joga uma fase apertando teclas de verdade: lê onde o explorador está e corrige o rumo. É o mesmo
 * raciocínio do LevelBot, só que por fora da página, como uma pessoa.
 */
export class KeyboardPilot {
  private readonly surfaces: readonly Surface[];
  private readonly held = new Set<string>();

  constructor(
    private readonly page: Page,
    layout: LevelLayout,
  ) {
    this.surfaces = firmSurfaces(layout);
  }

  async follow(route: readonly Waypoint[]): Promise<void> {
    let index = 0;
    let last: Player | null = null;
    for (;;) {
      const probe = await this.page.evaluate(() => {
        const { state, player } = window.jungleQuest ?? {};
        return { state, player };
      });
      const { player } = probe;
      if (probe.state !== 'playing' || !player) break;
      if (last && Math.hypot(player.x - last.x, player.z - last.z) > RETURN_JUMP) {
        // Caiu e voltou ao checkpoint: retoma do ponto já visitado mais próximo.
        const visited = route.slice(0, index + 1).map((point) => distance(player, point));
        index = visited.lastIndexOf(Math.min(...visited));
      }
      last = player;
      const target = route[index];
      if (!target) break;
      if (player.grounded && distance(player, target) < ARRIVED) index++;
      else await this.hold(this.keysFor(player, target));
    }
    await this.hold([]);
  }

  private keysFor(player: Player, target: Waypoint): readonly string[] {
    const away = distance(player, target);
    const [dirX, dirZ] = [(target.x - player.x) / away, (target.z - player.z) / away];
    const [sin, cos] = [Math.sin(player.yaw), Math.cos(player.yaw)];
    const [right, forward] = [dirX * cos - dirZ * sin, -dirX * sin - dirZ * cos];
    const turn = Math.round(Math.atan2(right, forward) / (Math.PI / 4));
    const edge = this.heightAt(player, dirX * EDGE_AHEAD, dirZ * EDGE_AHEAD);
    const wall = this.heightAt(player, dirX * WALL_AHEAD, dirZ * WALL_AHEAD);
    const mustJump =
      edge === null || edge < player.y - 0.4 || (wall !== null && wall > player.y + 0.4);
    return [
      ...(DIRECTIONS[(turn + 8) % 8] ?? []),
      ...(target.sprint ? ['ShiftLeft'] : []),
      // No ar, segurar o botão é o que faz o pulo ir até o alto.
      ...(mustJump || !player.grounded ? ['Space'] : []),
    ];
  }

  private heightAt({ x, y, z }: Player, dx: number, dz: number): number | null {
    const heights = this.surfaces
      .filter((surface) => surface.y < y + HEAD_ROOM && covers(surface, x + dx, z + dz))
      .map((surface) => surface.y);
    return heights.length > 0 ? Math.max(...heights) : null;
  }

  private async hold(keys: readonly string[]): Promise<void> {
    for (const key of [...this.held].filter((each) => !keys.includes(each))) {
      this.held.delete(key);
      await this.page.keyboard.up(key);
    }
    for (const key of keys.filter((each) => !this.held.has(each))) {
      this.held.add(key);
      await this.page.keyboard.down(key);
    }
  }
}

const distance = (from: Player, to: Waypoint): number => Math.hypot(to.x - from.x, to.z - from.z);
