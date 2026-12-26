import { type GameEventBus } from '@application/events/GameEvent';
import { type LevelLayout } from '@application/levels/LevelLayout';
import { type AudioPort } from '@application/ports/AudioPort';
import { type Vec3, vec3 } from '@domain/shared/Vec3';

export const PORTAL_HUM = 'portal';
export const LAVA_HISS = 'lava_burn';
export const EMITTER_SOUNDS: readonly string[] = [PORTAL_HUM, LAVA_HISS];
/** O som do portal sai do meio do arco, e não do chão. */
const PORTAL_HEIGHT = 1.8;

/** O que se pergunta à fase aberta. */
export interface EmitterView {
  readonly layout: Pick<LevelLayout, 'exit' | 'terrain'>;
  readonly isPortalOpen: boolean;
  readonly playerPosition: Vec3;
  readonly lavaHeight: number | null;
}

/** Sons contínuos do cenário: o portal aceso chama de longe, e a lava avisa que está perto. */
export class Emitters {
  constructor(
    events: GameEventBus,
    private readonly audio: Pick<AudioPort, 'setEmitter'>,
  ) {
    events.on('GameStateChanged', ({ to }) => {
      if (to !== 'playing' && to !== 'level_completed') this.silence();
    });
  }

  update({ layout, isPortalOpen, playerPosition, lavaHeight }: EmitterView): void {
    const { exit, terrain } = layout;
    const hasPortal = exit?.kind === 'portal' && isPortalOpen;
    const { x = 0, y = 0, z = 0 } = exit?.position ?? {};
    this.audio.setEmitter(PORTAL_HUM, hasPortal ? vec3(x, y + PORTAL_HEIGHT, z) : null);
    this.audio.setEmitter(LAVA_HISS, nearestLava(terrain.zones, playerPosition, lavaHeight));
  }

  private silence(): void {
    for (const name of EMITTER_SOUNDS) this.audio.setEmitter(name, null);
  }
}

/** Uma fonte só, no ponto de lava mais perto: dez poças soando juntas virariam chiado. */
function nearestLava(
  zones: LevelLayout['terrain']['zones'],
  { x, y, z }: Vec3,
  seaHeight: number | null,
): Vec3 | null {
  const points = zones
    .filter(({ surface }) => surface === 'lava')
    .map(({ position, width, depth }) =>
      vec3(
        clamp(x, position.x - width / 2, position.x + width / 2),
        position.y,
        clamp(z, position.z - depth / 2, position.z + depth / 2),
      ),
    );
  // O mar passa por baixo de tudo: o ponto mais perto dele é sempre o de baixo dos pés.
  if (seaHeight !== null) points.push(vec3(x, seaHeight, z));
  const distance = (point: Vec3) => Math.hypot(point.x - x, point.y - y, point.z - z);
  return points.reduce<Vec3 | null>(
    (best, point) => (best && distance(best) <= distance(point) ? best : point),
    null,
  );
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));
