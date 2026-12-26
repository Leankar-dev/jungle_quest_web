import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** Pasta final dos assets e pasta de cache dos arquivos-fonte (não versionar o cache). */
export const OUT = process.env.JQ_OUT ?? path.resolve(HERE, '../../assets');
export const CACHE = process.env.JQ_CACHE ?? path.resolve(HERE, '.cache');

export const HDRIS = {
  forest: 'rainforest_trail',
  desert: 'qwantani_sunset_puresky',
  ice: 'snowy_field',
  volcano: 'belfast_sunset_puresky',
};

/** ground = chão, rock = penhascos/golem, structure = ruínas e plataformas. */
export const TEXTURES = {
  forest: { ground: 'brown_mud_leaves_01', rock: 'aerial_rocks_02', structure: 'mossy_stone_wall' },
  desert: { ground: 'coast_sand_01', rock: 'sandstone_cracks', structure: 'large_sandstone_blocks_01' },
  ice: { ground: 'snow_02', rock: 'snow_field_aerial', structure: 'white_sandstone_blocks_02' },
  volcano: { ground: 'burned_ground_01', rock: 'dark_rock', structure: 'volcanic_rock_tiles' },
};

/** tris = orçamento de triângulos depois da otimização. */
export const MODELS = [
  { world: 'forest', id: 'island_tree_02', tris: 80000 },
  { world: 'forest', id: 'pachira_aquatica_01', tris: 16000 },
  { world: 'forest', id: 'fern_02', tris: 6300 },
  { world: 'forest', id: 'shrub_03', tris: 9000 },
  { world: 'forest', id: 'calathea_orbifolia_01', tris: 17000 },
  { world: 'forest', id: 'tree_stump_01', tris: 8000 },
  { world: 'forest', id: 'rock_moss_set_01', tris: 14000 },
  { world: 'desert', id: 'quiver_tree_02', tris: 28000 },
  { world: 'desert', id: 'namaqualand_boulder_04', tris: 8000 },
  { world: 'desert', id: 'dead_quiver_branch_01', tris: 8000 },
  { world: 'desert', id: 'cheiridopsis_succulent', tris: 16000 },
  { world: 'desert', id: 'lion_head', tris: 12000 },
  { world: 'ice', id: 'fir_sapling', tris: 66000 },
  { world: 'ice', id: 'namaqualand_boulder_05', tris: 8000 },
  { world: 'volcano', id: 'rock_07', tris: 7000 },
  { world: 'ice', id: 'dead_tree_trunk', tris: 10000 },
  { world: 'ice', id: 'moon_rock_01', tris: 6000 },
  { world: 'desert', id: 'rock_09', tris: 7000 },
  { world: 'volcano', id: 'rock_face_01', tris: 9000 },
  { world: 'volcano', id: 'gothic_statue', tris: 12000 },
  { world: 'common', id: 'treasure_chest', tris: 14000 },
  { world: 'common', id: 'wooden_crate_01', tris: 6600 },
  { world: 'common', id: 'wooden_barrels_01', tris: 12000 },
  { world: 'common', id: 'stone_fire_pit', tris: 3900 },
  { world: 'common', id: 'wooden_axe_03', tris: 3886 },
];
