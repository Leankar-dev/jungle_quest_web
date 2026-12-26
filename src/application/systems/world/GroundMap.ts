import { type LevelLayout } from '@application/levels/LevelLayout';
import { covers, type Surface, zoneSurface } from '@application/levels/surfaces';
import { type Vec3 } from '@domain/shared/Vec3';
import { type SurfaceProfile, SURFACES } from './surfaceProfiles';

const HEIGHT_TOLERANCE = 0.3;
const DANGER_MARGIN = 1;
/** A mancha desenhada tem a borda irregular: na dúvida, o jogador ainda está em chão firme. */
const SOFT_BORDER = 0.4;

/** Responde "que chão é este?" para um ponto da fase. */
export class GroundMap {
  private readonly zones: readonly { readonly area: Surface; readonly profile: SurfaceProfile }[];

  constructor({ terrain }: Pick<LevelLayout, 'terrain'>) {
    this.zones = terrain.zones.map((zone) => ({
      area: zoneSurface(zone),
      profile: SURFACES[zone.surface],
    }));
  }

  profileAt({ x, y, z }: Vec3): SurfaceProfile {
    const zone = this.zones.find(
      ({ area }) => Math.abs(y - area.y) <= HEIGHT_TOLERANCE && covers(area, x, z, SOFT_BORDER),
    );
    return zone?.profile ?? SURFACES.firm;
  }

  /** Longe o bastante de lava e areia movediça para alguém voltar aqui sem cair de novo. */
  isSafe({ x, y, z }: Vec3): boolean {
    return !this.zones.some(
      ({ area, profile: { burns, sinkSpeed } }) =>
        (burns || sinkSpeed > 0) &&
        Math.abs(y - area.y) <= HEIGHT_TOLERANCE &&
        covers(area, x, z, -DANGER_MARGIN),
    );
  }
}
