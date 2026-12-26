import { Scene } from 'three';
import { type GameEventBus } from '@application/events/GameEvent';
import { type LevelLayout } from '@application/levels/LevelLayout';
import { CombatParticles } from '../effects/CombatParticles';
import { ExplorerView } from '../characters/ExplorerView';
import { Stage, type StageContent, type StageContext } from '../scene/Stage';
import { type SurfaceLayers } from '../materials/surfaceLayers';
import { themeOf } from '../themes/themes';
import { buildBoss } from './bossBuilders';
import { ELEMENT_BUILDERS } from './elementBuilders';
import { levelRequests } from './levelAssets';
import { buildSpecial } from './specialBuilders';
import { WORLD_BUILDERS } from './worldBuilders';
import { type LevelView } from './LevelView';

/** Peça extra que só existe em desenvolvimento. */
export type DebugFactory = (scene: Scene, view: LevelView) => StageContent;

/** Transforma os dados de uma fase em uma cena pronta para desenhar. */
export async function createLevelStage(
  { renderer, assets, camera, onProgress }: StageContext,
  layout: LevelLayout,
  view: LevelView,
  events: GameEventBus,
  createDebug?: DebugFactory,
): Promise<Stage> {
  const theme = themeOf(layout.world, layout.storm);
  const bundle = await assets.loadAll(levelRequests(layout, theme), onProgress);
  const stage = new Stage(renderer, new Scene(), theme, bundle);
  // Antes do cenário: as plantas distantes são escondidas pela câmera deste quadro.
  stage.add(
    new ExplorerView(
      stage.scene,
      bundle,
      camera,
      stage.focus,
      (alpha) => view.player.frameAt(alpha),
      view,
    ),
  );
  const layers: SurfaceLayers = {
    snow: theme.snow,
    lavaHeight: layout.lava ? { value: layout.lava.level } : undefined,
  };
  const context = { stage, bundle, layout, view, camera, layers };
  for (const build of Object.values(ELEMENT_BUILDERS)) build(context);
  for (const build of Object.values(WORLD_BUILDERS)) build(context);
  buildBoss(context);
  buildSpecial(context);
  stage.add(new CombatParticles(stage.scene, bundle, camera, events, theme));
  if (createDebug) stage.add(createDebug(stage.scene, view));
  return stage;
}
