import { type LauncherHazard } from '@application/levels/LevelLayout';
import { vec3, type Vec3 } from '@domain/shared/Vec3';
import { LAUNCHER, toRadians } from './combatConfig';

const MUZZLE_GAP = 0.35;

/** Bloco de pedra que atira em ritmo fixo. Sempre brilha e soa antes: dá para aprender o tempo. */
export class Launcher {
  readonly muzzle: Vec3;
  readonly facing: number;
  private seconds = 0;
  private warned = false;

  constructor(readonly hazard: LauncherHazard) {
    this.facing = toRadians(hazard.turnDegrees);
    const { x, y, z } = hazard.position;
    const reach = LAUNCHER.size / 2 + MUZZLE_GAP;
    this.muzzle = vec3(
      x + Math.sin(this.facing) * reach,
      y + LAUNCHER.muzzleHeight,
      z + Math.cos(this.facing) * reach,
    );
  }

  /** Quanto do aviso já passou, de 0 (quieto) a 1 (vai atirar). */
  get warning(): number {
    const start = this.hazard.intervalSeconds - LAUNCHER.warningSeconds;
    return Math.max(0, (this.seconds - start) / LAUNCHER.warningSeconds);
  }

  update(deltaSeconds: number): 'warn' | 'fire' | null {
    this.seconds += deltaSeconds;
    if (this.seconds >= this.hazard.intervalSeconds) {
      this.seconds -= this.hazard.intervalSeconds;
      this.warned = false;
      return 'fire';
    }
    if (this.warned || this.warning === 0) return null;
    this.warned = true;
    return 'warn';
  }
}
