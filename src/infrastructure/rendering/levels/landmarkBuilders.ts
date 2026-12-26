import { textureOf, modelOf } from '../assets/threeAssets';
import { createPortalMaterial } from '../materials/portalMaterial';
import { applyRuneLight } from '../materials/runeLight';
import { type BuildContext } from './elementBuilders';
import { kitOf, NOISE } from './levelAssets';
import { addPieces, meshWithMaterial, ownMaterial, pieceOf, placeAt } from './pieces';

const PORTAL_OPEN_SECONDS = 0.9;
const RUNE_SECONDS = 0.9;
/** Com "menos movimento", a espiral ainda gira, mas devagar. */
const CALM_SPEED = 0.25;

/** O que orienta o jogador: por onde já passou e para onde vai. */
export const LANDMARK_BUILDERS: Readonly<Record<string, (context: BuildContext) => void>> = {
  checkpoints: buildCheckpoints,
  exit: buildExit,
};

function buildCheckpoints({ stage, bundle, layout, view }: BuildContext): void {
  const kit = modelOf(bundle, kitOf(layout.world)).scene;
  const checkpoints = layout.checkpoints.map(({ id, position, turnDegrees }) => {
    const piece = pieceOf(kit, 'checkpoint');
    placeAt(piece, position, turnDegrees);
    const rune = ownMaterial(piece, 'glow');
    const lit = { value: 0 };
    applyRuneLight(rune, lit);
    return { id, piece, rune, lit };
  });
  addPieces(
    stage,
    checkpoints.map(({ piece }) => piece),
    checkpoints.map(({ rune }) => rune),
  );
  stage.add({
    update: (deltaSeconds) => {
      const step = deltaSeconds / RUNE_SECONDS;
      for (const { id, lit } of checkpoints) {
        const isActive = view.activeCheckpoint === id;
        lit.value = Math.min(1, Math.max(0, lit.value + (isActive ? step : -step)));
      }
    },
    dispose: () => undefined,
  });
}

function buildExit({ stage, bundle, layout, view }: BuildContext): void {
  const { exit } = layout;
  if (exit?.kind !== 'portal') return;
  const portal = pieceOf(modelOf(bundle, kitOf(layout.world)).scene, 'portal');
  placeAt(portal, exit.position, exit.turnDegrees);
  const energy = meshWithMaterial(portal, 'portal');
  const time = { value: 0 };
  // Já aberto quando a fase começa, não há o que animar.
  const opened = { value: view.isPortalOpen ? 1 : 0 };
  const material = createPortalMaterial({
    noise: textureOf(bundle, NOISE),
    color: stage.theme.energy,
    time,
    opened,
  });
  energy.material = material;
  addPieces(stage, [portal], [material]);
  energy.castShadow = energy.receiveShadow = false;
  let speed = 1;
  stage.add({
    update: (deltaSeconds) => {
      // Fechado, só o arco de pedra: nada nele parece uma saída.
      energy.visible = view.isPortalOpen;
      if (!energy.visible) return;
      time.value += deltaSeconds * speed;
      opened.value = Math.min(1, opened.value + deltaSeconds / PORTAL_OPEN_SECONDS);
    },
    applyCalm: (calm) => {
      speed = calm ? CALM_SPEED : 1;
    },
    dispose: () => undefined,
  });
}
