import { type LevelLayout, type Ramp } from '@application/levels/LevelLayout';
import { covers, rampHeight, type Surface, zoneSurface } from '@application/levels/surfaces';
import { type Vec3 } from '@domain/shared/Vec3';
import { type SurfaceProfile, SURFACES } from './surfaceProfiles';

const HEIGHT_TOLERANCE = 0.3;
/** Na quina entre a ladeira e o plano, a cápsula ainda não encostou nas duas. */
const RAMP_TOLERANCE = 0.5;
const DANGER_MARGIN = 1;
/** A mancha desenhada tem a borda irregular: na dúvida, o jogador ainda está em chão firme. */
const SOFT_BORDER = 0.4;

/** Responde "que chão é este?" para um ponto da fase. */
export class GroundMap {
  private readonly zones: readonly { readonly area: Surface; readonly profile: SurfaceProfile }[];

  private readonly ramps: readonly Ramp[];
  /** O chefe do gelo congela o chão firme da arena inteira. */
  private floor: SurfaceProfile = SURFACES.firm;

  constructor({ terrain }: Pick<LevelLayout, 'terrain'>) {
    this.ramps = terrain.ramps;
    this.zones = terrain.zones.map((zone) => ({
      area: zoneSurface(zone),
      profile: SURFACES[zone.surface],
    }));
  }

  profileAt({ x, y, z }: Vec3): SurfaceProfile {
    const zone = this.zones.find(
      ({ area }) => Math.abs(y - area.y) <= HEIGHT_TOLERANCE && covers(area, x, z, SOFT_BORDER),
    );
    if (zone) return zone.profile;
    return this.downhillAt({ x, y, z }) ? SURFACES.slope : this.floor;
  }

  /** Para que lado de Z a ladeira desce sob este ponto; nulo no plano. */
  downhillAt({ x, y, z }: Vec3): 1 | -1 | null {
    for (const ramp of this.ramps) {
      const height = rampHeight(ramp, x, z);
      if (height === null || Math.abs(y - height) > RAMP_TOLERANCE) continue;
      return ramp.bottom.z > ramp.top.z ? 1 : -1;
    }
    return null;
  }

  freeze(): void {
    this.floor = SURFACES.ice;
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
