import { type WindSettings } from '@application/levels/LevelLayout';

export type WindPhase = 'calm' | 'warning' | 'gust';

export interface Gust {
  readonly phase: WindPhase;
  /** De 0 a 1. No aviso, só levanta poeira: ainda não empurra. */
  readonly strength: number;
}

export const WIND = {
  warningSeconds: 1,
  /** Cresce e diminui neste tempo, em vez de dar um tranco. */
  rampSeconds: 0.3,
  /** Com os pés no chão, o corpo resiste mais que no ar. */
  groundGrip: 0.55,
} as const;

const CALM: Gust = { phase: 'calm', strength: 0 };

/** A rajada em um instante. Só depende do relógio: o ritmo é sempre o mesmo e dá para aprender. */
export function gustAt({ calmSeconds, gustSeconds }: WindSettings, seconds: number): Gust {
  const cycle = calmSeconds + WIND.warningSeconds + gustSeconds;
  const now = seconds % cycle;
  if (now < calmSeconds) return CALM;
  const sinceWarning = now - calmSeconds;
  if (sinceWarning < WIND.warningSeconds) {
    return { phase: 'warning', strength: sinceWarning / WIND.warningSeconds };
  }
  const sinceGust = sinceWarning - WIND.warningSeconds;
  const edge = Math.min(sinceGust, gustSeconds - sinceGust);
  return { phase: 'gust', strength: Math.min(1, edge / WIND.rampSeconds) };
}
