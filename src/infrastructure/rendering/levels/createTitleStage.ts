import { type Stage, type StageContext } from '../scene/Stage';
import { createForestClearing } from './createForestClearing';

const RADIUS = 7.2;
const HEIGHT = 2.2;
const LOOK_HEIGHT = 1.7;
/** Vai e volta devagar, sem nunca entrar na mata. Em radianos. */
const SWAY = 0.22;
const SWAY_SPEED = 0.12;

/** A floresta viva atrás do menu de abertura. */
export async function createTitleStage(context: StageContext): Promise<Stage> {
  const { camera } = context;
  // Já no lugar: o primeiro quadro escolhe as plantas pelo que a câmera vê.
  camera.position.set(0, HEIGHT, RADIUS);
  camera.lookAt(0, LOOK_HEIGHT, 0);
  const stage = await createForestClearing(context);
  let seconds = 0;
  stage.add({
    update: (deltaSeconds) => {
      seconds += deltaSeconds;
      const angle = Math.sin(seconds * SWAY_SPEED) * SWAY;
      camera.position.set(Math.sin(angle) * RADIUS, HEIGHT, Math.cos(angle) * RADIUS);
      camera.lookAt(0, LOOK_HEIGHT, 0);
    },
    dispose: () => undefined,
  });
  return stage;
}
