import { Scene } from 'three';
import { type GameEventBus } from '@application/events/GameEvent';
import { footingOf } from '@application/levels/footing';
import { type LevelLayout } from '@application/levels/LevelLayout';
import { CombatParticles } from '../effects/CombatParticles';
import { ExplorerView } from '../characters/ExplorerView';
import { SceneDepth } from '../scene/SceneDepth';
import { Stage, type StageContent, type StageContext } from '../scene/Stage';
import { type SurfaceLayers } from '../materials/surfaceLayers';
import { themeOf } from '../themes/themes';
import { buildBoss } from './bossBuilders';
import { AMBIENT_BUILDERS } from './ambientBuilders';
import { ELEMENT_BUILDERS } from './elementBuilders';
import { LANDMARK_BUILDERS } from './landmarkBuilders';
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
  try {
    fillStage();
  } catch (error) {
    // Sem isto, os recursos de uma montagem que falhou ficariam presos na memória.
    stage.dispose();
    throw error;
  }
  return stage;

  function fillStage(): void {
    const footingAt = footingOf(layout);
    // Antes do cenário: as plantas distantes são escondidas pela câmera deste quadro.
    stage.add(
      new ExplorerView(
        stage.scene,
        bundle,
        camera,
        stage.focus,
        (alpha) => view.player.frameAt(alpha),
        view,
        (step) => {
          events.publish({ type: 'FootStep', ...step, footing: footingAt(step.position) });
        },
      ),
    );
    const depth = new SceneDepth(stage.scene, camera);
    stage.add(depth);
    const layers: SurfaceLayers = {
      snow: theme.snow,
      lavaHeight: layout.lava ? { value: layout.lava.level } : undefined,
    };
    const context = { renderer, stage, bundle, layout, view, camera, depth, layers };
    for (const build of Object.values(ELEMENT_BUILDERS)) build(context);
    for (const build of Object.values(LANDMARK_BUILDERS)) build(context);
    for (const build of Object.values(WORLD_BUILDERS)) build(context);
    for (const build of Object.values(AMBIENT_BUILDERS)) build({ ...context, events });
    buildBoss(context);
    buildSpecial(context);
    stage.add(
      new CombatParticles(
        { scene: stage.scene, bundle, camera, depth, theme, layout },
        events,
        () => view.player.frameAt(1).position,
      ),
    );
    if (createDebug) stage.add(createDebug(stage.scene, view));
  }
}
