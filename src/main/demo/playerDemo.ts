import { Group, Mesh, type MeshStandardMaterial, type Object3D, Scene } from 'three';
import { platformPosition } from '@application/systems/player/PlatformPath';
import { type CameraConfig, DEFAULT_CAMERA } from '@application/systems/player/CameraRig';
import { DEFAULT_MOVEMENT, type MovementConfig } from '@application/systems/player/MovementConfig';
import { PlayerController } from '@application/systems/player/PlayerController';
import { FIXED_STEP_SECONDS } from '@application/loop/GameLoop';
import { entityId, type EntityId } from '@domain/shared/ids';
import { type Vec3 } from '@domain/shared/Vec3';
import { BrowserInput, type InputDevice } from '@infrastructure/input/BrowserInput';
import { TouchReader } from '@infrastructure/input/TouchReader';
import { RapierPhysics } from '@infrastructure/physics/RapierPhysics';
import { type AssetRequest } from '@infrastructure/rendering/assets/AssetLoader';
import { cloneModel, modelOf } from '@infrastructure/rendering/assets/threeAssets';
import { EXPLORER_ASSETS, ExplorerView } from '@infrastructure/rendering/characters/ExplorerView';
import { createBoxGeometry } from '@infrastructure/rendering/scene/createBox';
import { createSign } from '@infrastructure/rendering/scene/createSign';
import { Stage, type StageContext } from '@infrastructure/rendering/scene/Stage';
import { forestTheme } from '@infrastructure/rendering/themes/forest';
import { createTuningPanel, type TuningNumber } from '@presentation/dev/TuningPanel';
import { DEFAULT_KEYS } from '@application/settings/KeyBindings';
import { describeKeyboard } from '@presentation/hud/ControlsHint';
import { ptBR } from '@presentation/i18n/pt-BR';
import {
  createSurfaceMaterial,
  enableShadows,
  surfaceOf,
  surfaceRequests,
} from '@infrastructure/rendering/materials/surfaceMaterial';
import {
  FLOOR,
  PLATFORM_PATH,
  PLATFORM_SIZE,
  signs,
  SPAWN,
  SPIKES,
  STARS,
  TRACK_BOXES,
} from './playerTrack';
import { type Demo } from './runDemo';

const STAR = 'models/common/star.glb';
const KIT = 'models/forest/kit.glb';
const STRUCTURE = 'textures/forest/structure';
const REQUESTS: readonly AssetRequest[] = [
  { path: forestTheme.hdri, type: 'hdri' },
  ...surfaceRequests(forestTheme.terrain.ground),
  ...surfaceRequests(STRUCTURE),
  { path: STAR, type: 'model' },
  { path: KIT, type: 'model' },
  ...EXPLORER_ASSETS,
];

const PLAYER = entityId('player');
const PLATFORM = entityId('platform');
const HAZARD = entityId('spikes');
const STAR_RETURN_SECONDS = 3;
const HURT_INTERVAL_SECONDS = 1.2;
const FALL_LIMIT_Y = -10;
const texts = ptBR.playerDemo;

/** Pista de testes do explorador em /?demo=player. */
export async function createPlayerDemo(): Promise<Demo> {
  const physics = await RapierPhysics.create();
  for (const box of [FLOOR, ...TRACK_BOXES]) physics.addSolid(box);
  physics.addPlatform(PLATFORM, PLATFORM_SIZE, PLATFORM_PATH.from);
  physics.addSensor(HAZARD, { kind: 'hazard', position: SPIKES, radius: 0.9 });
  const stars = STARS.map((position, i) => {
    const id = entityId(`star-${String(i)}`);
    physics.addSensor(id, { kind: 'item', position, radius: 0.6 });
    return { id, position, hiddenSeconds: 0 };
  });
  physics.addCharacter(PLAYER, SPAWN);
  // O Rapier só enxerga o que foi adicionado depois do primeiro passo.
  physics.step(FIXED_STEP_SECONDS);

  const player = new PlayerController(physics, PLAYER, SPAWN);
  player.respawn(SPAWN);
  const time = { previous: 0, current: 0 };
  let hurtCooldown = 0;
  let paused = false;
  let input: BrowserInput | null = null;
  let showStatus: () => void = () => undefined;

  const setPaused = (value: boolean): void => {
    paused = value;
    showStatus();
  };

  function touch(id: EntityId): void {
    const star = stars.find((candidate) => candidate.id === id);
    if (star) star.hiddenSeconds = STAR_RETURN_SECONDS;
    if (id === HAZARD && hurtCooldown <= 0) {
      hurtCooldown = HURT_INTERVAL_SECONDS;
      player.hurt();
    }
  }

  return {
    connect(root, canvas) {
      const status = document.createElement('p');
      status.className = 'hint';
      status.setAttribute('role', 'status');
      let device: InputDevice = 'keyboard';
      showStatus = () => {
        status.textContent = paused
          ? texts.paused
          : device === 'keyboard'
            ? describeKeyboard(DEFAULT_KEYS)
            : ptBR.controls[device];
      };
      input = new BrowserInput(
        canvas,
        () => DEFAULT_KEYS,
        new TouchReader(root, () => undefined),
        (next) => {
          device = next;
          showStatus();
        },
      );
      input.setEnabled(true);
      canvas.addEventListener('mousedown', () => {
        setPaused(false);
      });
      showStatus();
      root.append(status);
      if (import.meta.env.DEV) root.append(createPlayerTuning(player));
    },

    update(deltaSeconds) {
      const intent = input?.read(deltaSeconds);
      if (!intent) return;
      if (intent.pause) setPaused(!paused);
      time.previous = time.current;
      if (paused) return;

      time.current += deltaSeconds;
      physics.movePlatform(PLATFORM, platformPosition(PLATFORM_PATH, time.current));
      physics.step(deltaSeconds);
      player.update(deltaSeconds, intent);

      hurtCooldown -= deltaSeconds;
      for (const star of stars) star.hiddenSeconds -= deltaSeconds;
      for (const id of physics.sensorsTouching(PLAYER)) touch(id);
      if (player.motor.state.position.y < FALL_LIMIT_Y) player.respawn(SPAWN);
    },

    async createStage(context) {
      const stage = await createTrackStage(context, {
        platformAt: (alpha) =>
          platformPosition(PLATFORM_PATH, time.previous + (time.current - time.previous) * alpha),
        isStarVisible: (index) => (stars[index]?.hiddenSeconds ?? 0) <= 0,
        // Pausado, os dois instantes são o mesmo: sem isto, a imagem tremeria.
        player: (alpha) => player.frameAt(paused ? 1 : alpha),
      });
      return stage;
    },
  };
}

interface TrackView {
  readonly platformAt: (alpha: number) => ReturnType<typeof platformPosition>;
  readonly isStarVisible: (index: number) => boolean;
  readonly player: PlayerController['frameAt'];
}

async function createTrackStage(context: StageContext, view: TrackView): Promise<Stage> {
  const { renderer, assets, camera, onProgress } = context;
  const bundle = await assets.loadAll(REQUESTS, onProgress);
  const stage = new Stage(renderer, new Scene(), forestTheme, bundle);
  const pieces = new Group();
  stage.scene.add(pieces);

  const ground = createSurfaceMaterial(surfaceOf(bundle, forestTheme.terrain.ground));
  const stone = createSurfaceMaterial(surfaceOf(bundle, STRUCTURE));
  const boxes: Mesh[] = [];
  const addBox = (size: Vec3, material: MeshStandardMaterial): Mesh => {
    const mesh = new Mesh(createBoxGeometry(size, material === ground ? 4 : 2), material);
    boxes.push(mesh);
    pieces.add(mesh);
    return mesh;
  };
  addBox(FLOOR.size, ground).position.copy(FLOOR.position);
  for (const { size, position, tilt = 0 } of TRACK_BOXES) {
    const mesh = addBox(size, stone);
    mesh.position.copy(position);
    mesh.rotation.x = tilt;
  }
  const platform = addBox(PLATFORM_SIZE, stone);

  const spikes = cloneModel(modelOf(bundle, KIT)).getObjectByName('spikes');
  if (!spikes) throw new Error('Peça spikes não existe no kit');
  spikes.position.copy(SPIKES);
  pieces.add(spikes);
  const stars = STARS.map((position): Object3D => {
    const star = cloneModel(modelOf(bundle, STAR));
    star.position.copy(position);
    pieces.add(star);
    return star;
  });
  enableShadows(pieces);

  const labels = signs(texts.signs).map(({ text, position }) => {
    const sign = createSign(text);
    sign.sprite.position.copy(position);
    stage.scene.add(sign.sprite);
    return sign;
  });

  stage.add({
    update: (deltaSeconds, alpha) => {
      platform.position.copy(view.platformAt(alpha));
      stars.forEach((star, i) => {
        star.visible = view.isStarVisible(i);
        star.rotation.y += deltaSeconds * 1.4;
      });
    },
    dispose: () => {
      for (const label of labels) label.dispose();
      for (const box of boxes) box.geometry.dispose();
      ground.dispose();
      stone.dispose();
      pieces.removeFromParent();
    },
  });
  stage.add(new ExplorerView(stage.scene, bundle, camera, stage.focus, view.player));
  return stage;
}

type NumberKey<T> = { [K in keyof T]: T[K] extends number ? K : never }[keyof T] & string;

function createPlayerTuning(player: PlayerController): HTMLElement {
  const { motor, camera } = player;
  const movement = (
    key: NumberKey<MovementConfig> & keyof typeof texts.tuning,
    min: number,
    max: number,
    step: number,
  ): TuningNumber => ({
    label: texts.tuning[key],
    value: DEFAULT_MOVEMENT[key],
    min,
    max,
    step,
    onChange: (value) => {
      motor.config = { ...motor.config, [key]: value };
    },
  });
  const view = (
    key: NumberKey<CameraConfig> & keyof typeof texts.tuning,
    min: number,
    max: number,
    step: number,
  ): TuningNumber => ({
    label: texts.tuning[key],
    value: DEFAULT_CAMERA[key],
    min,
    max,
    step,
    onChange: (value) => {
      camera.config = { ...camera.config, [key]: value };
    },
  });

  return createTuningPanel({
    title: texts.tuning.title,
    resetLabel: texts.tuning.reset,
    numbers: [
      movement('runSpeed', 1, 10, 0.1),
      movement('sprintSpeed', 1, 14, 0.1),
      movement('jumpHeight', 0.4, 4, 0.1),
      movement('gravity', 5, 60, 1),
      movement('fallGravityScale', 1, 3, 0.1),
      movement('coyoteSeconds', 0, 0.4, 0.01),
      movement('jumpBufferSeconds', 0, 0.4, 0.01),
      movement('groundAcceleration', 5, 100, 1),
      movement('airAcceleration', 0, 60, 1),
      movement('turnRate', 2, 30, 1),
      view('distance', 2, 10, 0.1),
      view('height', 0.8, 3, 0.1),
      view('followRate', 1, 30, 1),
      view('sensitivity', 0.2, 3, 0.1),
    ],
    toggles: [
      {
        label: texts.tuning.invertY,
        value: DEFAULT_CAMERA.invertY,
        onChange: (invertY) => {
          camera.config = { ...camera.config, invertY };
        },
      },
    ],
    actions: [
      {
        label: texts.actions.hurt,
        onClick: () => {
          player.hurt();
        },
      },
      {
        label: texts.actions.die,
        onClick: () => {
          player.die();
        },
      },
      {
        label: texts.actions.celebrate,
        onClick: () => {
          player.celebrate();
        },
      },
      {
        label: texts.actions.respawn,
        onClick: () => {
          player.respawn(SPAWN);
        },
      },
    ],
  });
}
