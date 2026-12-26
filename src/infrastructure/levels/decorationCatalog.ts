export interface DecorationModel {
  readonly path: string;
  /** Cada variante é uma planta; cada planta pode ter mais de um nó do arquivo. */
  readonly variants: readonly (readonly string[])[];
  /** Cilindro simples, em metros na escala 1. Sem ele, o jogador atravessa. */
  readonly collider?: {
    readonly x: number;
    readonly z: number;
    readonly radius: number;
    readonly height: number;
  };
  /** Quanto balança, em fração da altura. */
  readonly wind?: number;
  readonly castShadow: boolean;
  /** Some além desta distância da câmera, em metros. */
  readonly maxDistance: number;
  /** Quanto enterrar a base, na escala 1. */
  readonly sink: number;
}

const lettered = (prefix: string, letters: string): string[][] =>
  letters.split(',').map((letter) => [prefix + letter]);

/** Os nomes que uma fase pode usar em `decoration`. */
export const DECORATION: Readonly<Record<string, DecorationModel>> = {
  tree: {
    path: 'models/forest/island_tree_02.glb',
    variants: [['island_tree_02_LOD0']],
    // O tronco nasce fora do centro da copa.
    collider: { x: -0.05, z: -0.85, radius: 0.36, height: 1.6 },
    wind: 0.012,
    castShadow: true,
    maxDistance: 75,
    sink: 0.08,
  },
  pachira: {
    path: 'models/forest/pachira_aquatica_01.glb',
    variants: ['b', 'c', 'd'].map((v) => [
      `pachira_aquatica_01_bark_${v}`,
      `pachira_aquatica_01_leaves_${v}`,
    ]),
    wind: 0.03,
    castShadow: true,
    maxDistance: 60,
    sink: 0.03,
  },
  fern: {
    path: 'models/forest/fern_02.glb',
    variants: lettered('fern_02_', 'a,b,c,d'),
    wind: 0.05,
    castShadow: true,
    maxDistance: 38,
    sink: 0.02,
  },
  calathea: {
    path: 'models/forest/calathea_orbifolia_01.glb',
    variants: lettered('calathea_orbifolia_01_', 'a,b,c'),
    wind: 0.05,
    castShadow: true,
    maxDistance: 38,
    sink: 0.02,
  },
  shrub: {
    path: 'models/forest/shrub_03.glb',
    variants: lettered('shrub_03_', 'a,b,c,d'),
    wind: 0.05,
    castShadow: false,
    maxDistance: 32,
    sink: 0.02,
  },
  rock: {
    path: 'models/forest/rock_moss_set_01.glb',
    variants: ['1', '3', '4', '6'].map((v) => [`rock_moss_set_01_rock0${v}`]),
    collider: { x: 0, z: 0, radius: 0.85, height: 0.65 },
    castShadow: true,
    maxDistance: 70,
    sink: 0,
  },
  stump: {
    path: 'models/forest/tree_stump_01.glb',
    variants: [['tree_stump_01']],
    collider: { x: 0, z: 0, radius: 0.45, height: 0.32 },
    castShadow: true,
    maxDistance: 45,
    sink: 0.02,
  },
};
