import {
  CircleGeometry,
  Mesh,
  MeshBasicMaterial,
  type MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  type PerspectiveCamera,
  type Texture,
} from 'three';
import { type SurfaceZone } from '@application/levels/LevelLayout';
import { zoneSurface } from '@application/levels/surfaces';
import { COLLAPSE } from '@application/systems/world/CollapsingPlatform';
import { ICICLE } from '@application/systems/world/Icicle';
import { modelOf, textureOf } from '../assets/threeAssets';
import { StormVeil } from '../effects/StormVeil';
import { Weather } from '../effects/Weather';
import { type WeatherLayer } from '../themes/WorldTheme';
import { createLavaMaterial } from '../materials/lavaMaterial';
import { createSurfaceMaterial, surfaceOf } from '../materials/surfaceMaterial';
import { createPatchGeometry } from '../scene/createPatch';
import { type Stage } from '../scene/Stage';
import { type BuildContext } from './elementBuilders';
import { changesArena, ICE, kitOf, LAVA, NOISE, particle, SOFT } from './levelAssets';
import { addPieces, pieceOf } from './pieces';

export interface WorldBuildContext extends Omit<BuildContext, 'camera'> {
  readonly camera: PerspectiveCamera;
}

/** Uma peça de cenário por mecânica. Só aparece o que a fase declara. */
export const WORLD_BUILDERS: Readonly<Record<string, (context: WorldBuildContext) => void>> = {
  zones: buildZones,
  lava: buildLava,
  collapsing: buildCollapsing,
  icicles: buildIcicles,
  weather: buildWeather,
};

const PATCH_TILE_METERS = 4;
/** m/s com que a areia escorre: é o que a separa, à primeira vista, do chão firme. */
const SAND_FLOW = 0.09;
const WET_SAND = 0x94744c;
/** O mar de lava vai além da neblina. */
const SEA_MARGIN = 90;
const LAVA_LIGHTS = [
  { x: -5, z: -7 },
  { x: 6, z: -2 },
] as const;
const LAVA_LIGHT = { color: 0xff5a18, intensity: 26, reach: 15, height: 1.6 } as const;
/** Mais fina que as outras: dá para ver, antes de pisar, que não aguenta. */
const SLAB_THICKNESS = 0.4;
const SHAKE_METERS = 0.045;
const SHAKE_SPEED = 55;
const FALL_GRAVITY = 14;
const FALL_VISIBLE_SECONDS = 1.2;
const RETURN_SECONDS = 0.35;
const SHADOW_LIFT = 0.03;

function buildZones({ stage, bundle, layout }: WorldBuildContext): void {
  const { zones } = layout.terrain;
  const of = (surface: SurfaceZone['surface']) => zones.filter((zone) => zone.surface === surface);

  for (const zone of of('ice')) {
    const material = createSurfaceMaterial(surfaceOf(bundle, ICE));
    material.roughness = 0.55;
    material.envMapIntensity = 1.6;
    addPatch(stage, zone, material);
  }

  const pits = of('quicksand');
  if (pits.length > 0) {
    // Cópias só para poder deslizar: a imagem na placa de vídeo é a mesma do chão.
    const { color, normal, arm } = surfaceOf(bundle, stage.theme.terrain.ground);
    const copies = [color, normal, arm].map((texture) => texture.clone());
    const [map, normalMap, armMap] = copies as [Texture, Texture, Texture];
    for (const zone of pits) {
      const material = createSurfaceMaterial({ color: map, normal: normalMap, arm: armMap });
      material.color.setHex(WET_SAND);
      material.normalScale.setScalar(1.8);
      addPatch(stage, zone, material);
    }
    stage.add({
      update: (deltaSeconds) => {
        const step = (SAND_FLOW * deltaSeconds) / PATCH_TILE_METERS;
        for (const texture of copies) {
          texture.offset.x += step;
          texture.offset.y += step * 0.6;
        }
      },
      dispose: () => {
        for (const texture of copies) texture.dispose();
      },
    });
  }

  const pools = of('lava');
  if (pools.length > 0) {
    const time = { value: 0 };
    for (const zone of pools) addPatch(stage, zone, lavaOf({ bundle }, time, true));
    stage.add({
      update: (deltaSeconds) => {
        time.value += deltaSeconds;
      },
      dispose: () => undefined,
    });
  }
}

function addPatch(
  stage: Stage,
  zone: SurfaceZone,
  material: MeshStandardMaterial | ReturnType<typeof createLavaMaterial>,
): void {
  const geometry = createPatchGeometry(zoneSurface(zone), PATCH_TILE_METERS);
  material.vertexColors = material.transparent = true;
  material.depthWrite = false;
  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;
  stage.scene.add(mesh);
  stage.add({
    dispose: () => {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  });
}

const lavaOf = (
  { bundle }: Pick<WorldBuildContext, 'bundle'>,
  time: { value: number },
  hasSoftEdge: boolean,
) =>
  createLavaMaterial(
    {
      color: textureOf(bundle, LAVA.color),
      emissive: textureOf(bundle, LAVA.emissive),
      noise: textureOf(bundle, NOISE),
    },
    time,
    hasSoftEdge,
  );

/** O mar de lava, e poucas luzes que acompanham o jogador em vez de uma por poça. */
function buildLava({ stage, bundle, layout, view, layers }: WorldBuildContext): void {
  const { lavaHeight } = layers;
  if (!layout.lava || !lavaHeight) return;
  const { min, max } = layout.bounds;
  const time = { value: 0 };
  const geometry = new PlaneGeometry(
    max.x - min.x + SEA_MARGIN * 2,
    max.z - min.z + SEA_MARGIN * 2,
  ).rotateX(-Math.PI / 2);
  const material = lavaOf({ bundle }, time, false);
  const sea = new Mesh(geometry, material);
  sea.position.set((min.x + max.x) / 2, 0, (min.z + max.z) / 2);
  const lights = LAVA_LIGHTS.map(({ x, z }, i) => {
    const light = new PointLight(LAVA_LIGHT.color, 0, LAVA_LIGHT.reach);
    return { light, x, z, phase: i * 2.1 };
  });
  stage.scene.add(sea, ...lights.map(({ light }) => light));
  stage.add({
    update: (deltaSeconds, alpha) => {
      time.value += deltaSeconds;
      const height = view.world.lavaHeightAt(alpha) ?? 0;
      lavaHeight.value = sea.position.y = height;
      for (const { light, x, z, phase } of lights) {
        light.position.set(stage.focus.x + x, height + LAVA_LIGHT.height, stage.focus.z + z);
        light.intensity = LAVA_LIGHT.intensity * (0.8 + 0.2 * Math.sin(time.value * 2.3 + phase));
      }
    },
    applyQuality: ({ ambientOcclusion }) => {
      // No nível mais leve, só o brilho por altura, que não custa quase nada.
      for (const { light } of lights) light.visible = ambientOcclusion !== 'off';
    },
    dispose: () => {
      sea.removeFromParent();
      geometry.dispose();
      material.dispose();
      for (const { light } of lights) light.removeFromParent();
    },
  });
}

function buildCollapsing({ stage, bundle, layout, view }: WorldBuildContext): void {
  const { collapsing } = view.world;
  if (collapsing.length === 0) return;
  const kit = modelOf(bundle, kitOf(layout.world)).scene;
  const slabs = collapsing.map((state) => {
    const piece = pieceOf(kit, state.platform.model);
    piece.scale.y *= SLAB_THICKNESS;
    return { state, piece, thickness: piece.scale.y, width: piece.scale.x };
  });
  addPieces(
    stage,
    slabs.map(({ piece }) => piece),
  );
  let seconds = 0;
  stage.add({
    update: (deltaSeconds) => {
      seconds += deltaSeconds;
      slabs.forEach(({ state, piece, thickness, width }, i) => {
        const { phase, secondsInPhase, platform } = state;
        piece.position.copy(platform.position);
        piece.visible = phase !== 'gone' || secondsInPhase < FALL_VISIBLE_SECONDS;
        let size = 1;
        if (phase === 'shaking') {
          // Treme cada vez mais até soltar.
          const reach = SHAKE_METERS * (0.4 + secondsInPhase / COLLAPSE.shakeSeconds);
          piece.position.x += Math.sin(seconds * SHAKE_SPEED + i) * reach;
          piece.position.z += Math.cos(seconds * SHAKE_SPEED * 0.9 + i) * reach;
        } else if (phase === 'gone') {
          piece.position.y -= (FALL_GRAVITY * secondsInPhase ** 2) / 2;
        } else {
          size = Math.min(1, 0.2 + secondsInPhase / RETURN_SECONDS);
        }
        piece.scale.set(width * size, thickness, width * size);
      });
    },
    dispose: () => undefined,
  });
}

function buildIcicles({ stage, bundle, layout, view }: WorldBuildContext): void {
  const { icicles } = view.world;
  if (icicles.length === 0) return;
  const kit = modelOf(bundle, kitOf(layout.world)).scene;
  const geometry = new CircleGeometry(ICICLE.hitRadius * 2.4, 20).rotateX(-Math.PI / 2);
  const pieces = icicles.map((icicle) => {
    const { position } = icicle.hazard;
    const material = new MeshBasicMaterial({
      map: textureOf(bundle, SOFT),
      color: 0x02060c,
      transparent: true,
      depthWrite: false,
    });
    const shadow = new Mesh(geometry, material);
    shadow.position.set(position.x, icicle.floorY + SHADOW_LIFT, position.z);
    const piece = pieceOf(kit, 'icicle');
    return { icicle, piece, shadow, material, size: piece.scale.x };
  });
  addPieces(
    stage,
    pieces.map(({ piece }) => piece),
  );
  for (const { shadow } of pieces) stage.scene.add(shadow);
  let seconds = 0;
  stage.add({
    update: (deltaSeconds) => {
      seconds += deltaSeconds;
      pieces.forEach(({ icicle, piece, shadow, material, size }, i) => {
        const { phase, secondsInPhase, drop, hazard } = icicle;
        const shake = phase === 'shaking' ? SHAKE_METERS : 0;
        piece.position.set(
          hazard.position.x + Math.sin(seconds * SHAKE_SPEED + i) * shake,
          hazard.position.y - drop,
          hazard.position.z + Math.cos(seconds * SHAKE_SPEED * 0.8 + i) * shake,
        );
        // Quebrada, some; depois cresce de novo, devagar, no mesmo lugar.
        const grown = phase === 'broken' ? secondsInPhase / ICICLE.regrowSeconds : 1;
        const isGrowing = phase === 'broken' && grown > 0.5;
        piece.visible = phase !== 'broken' || isGrowing;
        if (isGrowing) piece.position.y = hazard.position.y;
        piece.scale.setScalar(size * (isGrowing ? grown * 2 - 1 : 1));

        // A sombra é o aviso: escurece e fecha sobre o ponto em que vai cair.
        const warning =
          phase === 'shaking' ? secondsInPhase / ICICLE.shakeSeconds : phase === 'falling' ? 1 : 0;
        shadow.visible = warning > 0;
        material.opacity = 0.6 + warning * 0.4;
        shadow.scale.setScalar(1.6 - warning * 0.6);
      });
    },
    dispose: () => {
      geometry.dispose();
      for (const { shadow, material } of pieces) {
        shadow.removeFromParent();
        material.dispose();
      }
    },
  });
}

function buildWeather({ stage, bundle, layout, view, camera }: WorldBuildContext): void {
  const { wind } = layout;
  const heading = ((wind?.turnDegrees ?? 0) * Math.PI) / 180;
  const speed = wind?.speed ?? 0;
  const flow = () => {
    const { phase, strength } = view.world.gust;
    // Durante o aviso, a poeira já corre: é ela que mostra o lado do vento.
    const felt = phase === 'warning' ? strength * 0.6 : strength;
    return {
      x: Math.sin(heading) * speed * felt,
      z: Math.cos(heading) * speed * felt,
      strength: felt,
    };
  };
  const { theme } = stage;
  const storm = changesArena(layout, 'sandstorm') ? theme.storm?.weather : undefined;
  const add = (layers: readonly WeatherLayer[], presence?: () => number): void => {
    for (const layer of layers) {
      const map = textureOf(bundle, particle(layer.texture));
      stage.add(new Weather(stage.scene, layer, map, camera, { flow, presence }));
    }
  };
  add(theme.weather);
  if (!storm) return;
  add(storm, () => view.world.stormStrength);
  stage.add(new StormVeil(stage, camera, () => view.world.stormStrength));
}
