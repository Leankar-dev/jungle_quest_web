import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  clearingHeight,
  createForestClearing,
} from '@infrastructure/rendering/levels/createForestClearing';
import { type Stage, type StageContext } from '@infrastructure/rendering/scene/Stage';
import { type Demo } from './runDemo';

export const createForestDemo = (): Demo => ({ createStage });

async function createStage(context: StageContext): Promise<Stage> {
  const { renderer, camera } = context;
  const stage = await createForestClearing(context);
  camera.position.set(0, 2.2, 7.2);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.7, 0);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 3;
  controls.maxDistance = 16;
  controls.maxPolarAngle = Math.PI * 0.52;
  stage.add({
    update: () => {
      controls.update();
      // A câmera nunca entra no chão.
      camera.position.y = Math.max(
        camera.position.y,
        clearingHeight(camera.position.x, camera.position.z) + 0.4,
      );
    },
    dispose: () => {
      controls.dispose();
    },
  });
  return stage;
}
