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
  /** Até onde do jogador faz sombra, em metros. Zero: nunca. Sem valor: em toda a área do sol. */
  readonly shadowDistance?: number;
  /** A partir desta distância da câmera, vira uma imagem. Só para modelos muito pesados. */
  readonly impostorFrom?: number;
  /** Material que fica fora da sombra, por pesar mais do que aparece. */
  readonly shadowSkips?: string;
  /** Some além desta distância da câmera, em metros. */
  readonly maxDistance: number;
  /** Quanto enterrar a base, na escala 1. */
  readonly sink: number;
  /** Junta neve no topo, nos mundos em que neva. */
  readonly takesSnow?: boolean;
  /** Transparente de verdade, e não uma folha recortada. */
  readonly isGlass?: boolean;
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
    impostorFrom: 6,
    shadowDistance: 14,
    // 64 mil dos 80 mil triângulos. Tronco e folhas já desenham a sombra.
    shadowSkips: 'island_tree_02_branches',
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
    shadowDistance: 18,
    maxDistance: 60,
    sink: 0.03,
  },
  fern: {
    path: 'models/forest/fern_02.glb',
    variants: lettered('fern_02_', 'a,b,c,d'),
    wind: 0.05,
    shadowDistance: 12,
    maxDistance: 38,
    sink: 0.02,
  },
  calathea: {
    path: 'models/forest/calathea_orbifolia_01.glb',
    variants: lettered('calathea_orbifolia_01_', 'a,b,c'),
    wind: 0.05,
    shadowDistance: 12,
    maxDistance: 38,
    sink: 0.02,
  },
  shrub: {
    path: 'models/forest/shrub_03.glb',
    variants: lettered('shrub_03_', 'a,b,c,d'),
    wind: 0.05,
    shadowDistance: 0,
    maxDistance: 32,
    sink: 0.02,
  },
  rock: {
    path: 'models/forest/rock_moss_set_01.glb',
    variants: ['1', '3', '4', '6'].map((v) => [`rock_moss_set_01_rock0${v}`]),
    collider: { x: 0, z: 0, radius: 0.85, height: 0.65 },
    maxDistance: 70,
    sink: 0,
  },
  stump: {
    path: 'models/forest/tree_stump_01.glb',
    variants: [['tree_stump_01']],
    collider: { x: 0, z: 0, radius: 0.45, height: 0.32 },
    maxDistance: 45,
    sink: 0.02,
  },

  // Deserto
  succulent: {
    path: 'models/desert/cheiridopsis_succulent.glb',
    variants: lettered('cheiridopsis_succulent_', 'a_LOD0,b_LOD0,c_LOD0,f_LOD0'),
    shadowDistance: 0,
    maxDistance: 34,
    sink: 0.01,
  },
  dead_branch: {
    path: 'models/desert/dead_quiver_branch_01.glb',
    variants: [['dead_quiver_branch_01']],
    maxDistance: 45,
    sink: 0.02,
  },
  lion: {
    path: 'models/desert/lion_head.glb',
    variants: [['lion_head']],
    collider: { x: 0, z: 0, radius: 0.13, height: 0.44 },
    maxDistance: 90,
    sink: 0.01,
  },
  boulder: {
    path: 'models/desert/namaqualand_boulder_04.glb',
    variants: [['boulder_04']],
    collider: { x: 0, z: 0, radius: 1.05, height: 1.6 },
    maxDistance: 110,
    sink: 0.12,
  },
  quiver_tree: {
    path: 'models/desert/quiver_tree_02.glb',
    variants: [['quiver_tree_02']],
    collider: { x: 0, z: 0, radius: 0.09, height: 0.9 },
    wind: 0.008,
    impostorFrom: 28,
    maxDistance: 80,
    sink: 0.02,
  },
  desert_rock: {
    path: 'models/desert/rock_09.glb',
    variants: [['rock_09_LOD0']],
    maxDistance: 40,
    sink: 0.004,
  },

  // Gelo
  fallen_trunk: {
    path: 'models/ice/dead_tree_trunk.glb',
    variants: [['dead_tree_trunk']],
    maxDistance: 55,
    sink: 0.03,
    takesSnow: true,
  },
  fir: {
    path: 'models/ice/fir_sapling.glb',
    variants: lettered('fir_sapling_', 'a,b,c'),
    collider: { x: 0, z: 0, radius: 0.06, height: 0.8 },
    wind: 0.01,
    impostorFrom: 18,
    maxDistance: 60,
    sink: 0.02,
    takesSnow: true,
  },
  moon_rock: {
    path: 'models/ice/moon_rock_01.glb',
    // A versão leve: de perto, a neve cobre a diferença.
    variants: [['moon_rock_01_LOD1']],
    maxDistance: 60,
    sink: 0.01,
    takesSnow: true,
  },
  snow_boulder: {
    path: 'models/ice/namaqualand_boulder_05.glb',
    variants: [['namaqualand_boulder_05']],
    collider: { x: 0, z: 0, radius: 0.42, height: 0.45 },
    maxDistance: 90,
    sink: 0.05,
    takesSnow: true,
  },
  crystals: {
    path: 'models/ice/kit.glb',
    variants: [['ice_crystals']],
    collider: { x: 0, z: 0, radius: 0.6, height: 1.5 },
    maxDistance: 100,
    sink: 0.05,
    isGlass: true,
  },

  // Vulcão
  statue: {
    path: 'models/volcano/gothic_statue.glb',
    variants: [['gothic_statue']],
    collider: { x: 0, z: 0, radius: 0.5, height: 1.7 },
    maxDistance: 90,
    sink: 0.01,
  },
  red_rock: {
    path: 'models/volcano/rock_07.glb',
    variants: [['rock_07']],
    maxDistance: 45,
    sink: 0.01,
  },
  rock_face: {
    path: 'models/volcano/rock_face_01.glb',
    variants: [['rock_face_01']],
    maxDistance: 130,
    sink: 0.2,
  },
  brazier: {
    path: 'models/common/stone_fire_pit.glb',
    variants: [['stone_fire_pit']],
    collider: { x: 0, z: 0, radius: 0.7, height: 0.35 },
    maxDistance: 45,
    sink: 0.01,
  },
};
