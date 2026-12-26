import { type PlayerIntent } from '@application/ports/InputPort';

/** Leitura de um dispositivo. `used` diz se a pessoa mexeu nele desde a última. */
export interface DeviceReading {
  readonly used: boolean;
  readonly intent: PlayerIntent;
}
