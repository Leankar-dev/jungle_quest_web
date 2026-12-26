import { Scene } from 'three';
import { type GameEventBus } from '@application/events/GameEvent';
import { type LevelLayout } from '@application/levels/LevelLayout';
import { type WorldId } from '@domain/shared/ids';
import { CombatParticles } from '../effects/CombatParticles';
import { ExplorerView } from '../characters/ExplorerView';
import { Stage, type StageContent, type StageContext } from '../scene/Stage';
import { forestTheme } from '../themes/forest';
import { type WorldTheme } from '../themes/WorldTheme';
import { ELEMENT_BUILDERS } from './elementBuilders';
import { levelRequests } from './levelAssets';
import { type LevelView } from './LevelView';

/** Os outros mundos entram com as fases deles. */
const THEMES: Partial<Record<WorldId, WorldTheme>> = { forest: forestTheme };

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
  const theme = THEMES[layout.world];
  if (!theme) throw new Error(`O mundo ${layout.world} ainda não tem tema visual`);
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
  for (const build of Object.values(ELEMENT_BUILDERS)) {
    build({ stage, bundle, layout, view, camera });
  }
  stage.add(new CombatParticles(stage.scene, bundle, camera, events));
  if (createDebug) stage.add(createDebug(stage.scene, view));
  return stage;
}
