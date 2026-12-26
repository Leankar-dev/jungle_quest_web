import { type Waypoint } from './LevelBot';

/** Caminhos de quem já conhece as fases, para o LevelBot. */
const at = (x: number, z: number, more: Partial<Waypoint> = {}): Waypoint => ({ x, z, ...more });

export const FOREST_1: readonly Waypoint[] = [
  at(0, -11),
  at(0, -26),
  at(1, -40),
  at(1, -47),
  at(7.4, -49.5),
  at(7.4, -55),
  at(5, -59),
  at(5, -67),
  at(8, -72.8),
  at(8, -88, { sprint: true }),
  at(8, -98, { sprint: true }),
  at(8, -101),
  at(8, -110),
];

const FERRY = { id: 'ferry', y: 0, z: -10 };
const LIFT = { id: 'lift', x: 31.2, z: -15 };
export const FOREST_2: readonly Waypoint[] = [
  at(0, -7),
  at(0, -15),
  // Oeste: escalada.
  at(-11.5, -11),
  at(-17, -10),
  at(-21.5, -13),
  at(-21.5, -18),
  at(-17, -20.2),
  at(-15.4, -24),
  at(-17, -25.4),
  at(-15, -24),
  at(-10, -17),
  // Leste: balsa e elevador.
  at(12, -10),
  at(17.2, -10, { waitFor: { ...FERRY, x: 17.2 } }),
  at(31.2, -10, { waitFor: { ...FERRY, x: 25 } }),
  at(31.2, -15, { waitFor: { ...LIFT, y: 0.6 } }),
  at(31.2, -20, { waitFor: { ...LIFT, y: 4.2 } }),
  at(31.2, -21.6),
  at(23.8, -21),
  at(17.4, -20.5),
  at(9.5, -16.5),
  at(5.6, -17.5),
  at(5.6, -28.5),
  // Norte: espinhos.
  at(7, -34),
  at(11, -36),
  at(11, -39.8),
  at(5, -40),
  at(5, -44.8),
  at(11, -45),
  at(11, -49.7),
  at(8, -51.2),
  at(11, -49.7),
  at(11, -45),
  at(5, -45),
  at(5, -40),
  at(11, -40),
  at(11, -36),
  at(7, -33),
  at(5.6, -28.5),
  at(5.6, -18),
  at(0, -20),
  at(0, -27),
];

const RAFT = { id: 'raft', y: 1.5, z: -38 };
export const FOREST_3: readonly Waypoint[] = [
  at(0, -10),
  at(2, -19),
  at(5, -25),
  at(3, -33.5),
  at(9.5, -39),
  at(0, -38),
  at(-5.4, -38, { waitFor: { ...RAFT, x: -5.4 } }),
  at(-17, -38, { waitFor: { ...RAFT, x: -11 } }),
  at(-19, -36.8),
  at(-24.5, -42),
  at(-22, -45),
  at(-22, -51),
  at(-18, -55.5),
  at(-17, -61),
  at(-18.2, -65.5),
  at(-14, -71.5),
  at(-10, -66),
];
