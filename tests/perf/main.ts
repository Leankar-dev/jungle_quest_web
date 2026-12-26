import { FIXED_STEP_SECONDS } from '@application/loop/GameLoop';
import { NO_INTENT, type PlayerIntent } from '@application/ports/InputPort';
import { type LevelId } from '@domain/shared/ids';
import { type QualityLevel } from '@infrastructure/rendering/quality';
import { SeededRandom } from '@infrastructure/system/SeededRandom';
import { LevelWorld } from '@main/game/LevelWorld';
import { createTestGame } from '../doubles/createTestGame';
import * as desert from '../doubles/desertRoutes';
import { FakeProgressRepository } from '../doubles/FakeProgressRepository';
import * as forest from '../doubles/forestRoutes';
import * as ice from '../doubles/iceRoutes';
import * as special from '../doubles/specialRoutes';
import { BossBot } from '../doubles/BossBot';
import { type Waypoint } from '../doubles/LevelBot';
import { before, loadLayout, openLevel, progressWith } from '../doubles/openLevel';
import * as volcano from '../doubles/volcanoRoutes';

const ROUTES: Readonly<Partial<Record<LevelId, readonly Waypoint[]>>> = {
  'forest-1': forest.FOREST_1,
  'forest-2': forest.FOREST_2,
  'forest-3': forest.FOREST_3,
  'forest-special': special.FOREST_SPECIAL,
  'desert-1': desert.DESERT_1,
  'desert-2': desert.DESERT_2,
  'desert-special': special.DESERT_SPECIAL,
  'ice-1': ice.ICE_1,
  'ice-2': ice.ICE_2,
  'ice-3': ice.ICE_3,
  'ice-special': special.ICE_SPECIAL,
  'volcano-1': volcano.VOLCANO_1,
  'volcano-2': volcano.VOLCANO_2,
  'volcano-3': volcano.VOLCANO_3,
  'volcano-special': special.VOLCANO_SPECIAL,
};
/** Sem trajeto pronto: olha em volta por este tempo, em passos. */
const LOOK_AROUND_STEPS = 1200;
const FIGHT_SECONDS = 120;
const SEED = 1;

export interface PerfRequest {
  readonly level: LevelId;
  readonly quality: QualityLevel;
  /** Passos de 1/60 s entre um quadro medido e o próximo. */
  readonly stepsPerFrame: number;
  /** Repete o trajeto; a memória é lida ao fim de cada volta. */
  readonly laps?: number;
}

export interface PerfReport {
  readonly loadMs: number;
  /** O pedaço contínuo mais longo em que a página não respondeu durante o carregamento. */
  readonly longestBlockMs: number;
  /** Regras e física + ordens de desenho, sem esperar a placa de vídeo. */
  readonly cpuMs: readonly number[];
  /** Até a placa de vídeo terminar o quadro. */
  readonly totalMs: readonly number[];
  readonly drawCalls: readonly number[];
  readonly triangles: readonly number[];
  readonly memory: readonly {
    readonly geometries: number;
    readonly textures: number;
    readonly programs: number;
    readonly heapMb: number | null;
    readonly videoMb: number;
  }[];
}

/** Joga a fase sem desenhar e anota cada comando: repetidos, eles dão sempre os mesmos quadros. */
async function recordIntents(level: LevelId): Promise<readonly PlayerIntent[]> {
  const route = ROUTES[level];
  const { play, bot, isOver, dispose } = await openLevel(level, before(level), SEED);
  const intents: PlayerIntent[] = [];
  const update = play.update.bind(play);
  play.update = (seconds, intent) => {
    intents.push(intent);
    update(seconds, intent);
  };
  if (route) bot.follow(route, isOver);
  else if (play.boss) new BossBot(play, 1, new SeededRandom(SEED)).run(isOver, FIGHT_SECONDS);
  else {
    const look = { x: (Math.PI * 2) / LOOK_AROUND_STEPS, y: 0 };
    for (let i = 0; i < LOOK_AROUND_STEPS; i++) {
      play.update(FIXED_STEP_SECONDS, { ...NO_INTENT, look });
    }
  }
  dispose();
  return intents;
}

const nextFrame = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      resolve();
    });
  });

/** Soma o que cada textura ocupa na placa: o navegador não informa esse total. */
function watchVideoMemory(gl: WebGL2RenderingContext): () => number {
  const sizes = new Map<unknown, number>();
  const bytesOf = (format: number) =>
    ({ [gl.R8]: 1, [gl.RG8]: 2, [gl.RGBA16F]: 8, [gl.RGBA32F]: 16, [gl.R11F_G11F_B10F]: 4 })[
      format
    ] ?? 4;
  const store = gl.texStorage2D.bind(gl);
  gl.texStorage2D = (target, levels, format, width, height) => {
    store(target, levels, format, width, height);
    const texture: unknown = gl.getParameter(gl.TEXTURE_BINDING_2D);
    // Cada redução tem um quarto da anterior: juntas, somam mais um terço.
    sizes.set(texture, width * height * bytesOf(format) * (levels > 1 ? 4 / 3 : 1));
  };
  const remove = gl.deleteTexture.bind(gl);
  gl.deleteTexture = (texture) => {
    sizes.delete(texture);
    remove(texture);
  };
  return () => [...sizes.values()].reduce((sum, size) => sum + size, 0) / 2 ** 20;
}

function heapMb(): number | null {
  // Só existe com a opção que o run.mjs liga.
  if ('gc' in window) (window.gc as () => void)();
  const memory: unknown = 'memory' in performance ? performance.memory : null;
  if (typeof memory !== 'object' || memory === null || !('usedJSHeapSize' in memory)) return null;
  return Number(memory.usedJSHeapSize) / 2 ** 20;
}

async function runPerf(request: PerfRequest): Promise<PerfReport> {
  const { level, quality, stepsPerFrame, laps = 1 } = request;
  const container = document.getElementById('stage');
  if (!container) throw new Error('A página de medição precisa de #stage');
  const intents = await recordIntents(level);
  const layout = await loadLayout(level);
  const progress = progressWith(before(level));
  const report = {
    cpuMs: [] as number[],
    totalMs: [] as number[],
    drawCalls: [] as number[],
    triangles: [] as number[],
    memory: [] as PerfReport['memory'][number][],
  };
  const blocks: number[] = [];
  const observer = new PerformanceObserver((list) => {
    for (const { duration } of list.getEntries()) blocks.push(duration);
  });
  observer.observe({ entryTypes: ['longtask'] });

  const game = createTestGame(progress, new FakeProgressRepository(progress), [layout]);
  const world = new LevelWorld(
    {
      container,
      onProgress: () => undefined,
      onError: (error) => {
        throw error;
      },
    },
    {
      events: game.events,
      session: game.session,
      clock: game.clock,
      random: new SeededRandom(SEED),
      actions: game,
    },
  );
  const { renderer } = world;
  renderer.setQuality(quality);
  const gl = renderer.canvas.getContext('webgl2');
  if (!gl) throw new Error('Sem WebGL 2');
  const videoMb = watchVideoMemory(gl);
  const pixel = new Uint8Array(4);

  let loadMs = 0;
  let longestBlockMs = 0;
  for (let lap = 0; lap < laps; lap++) {
    const start = performance.now();
    await world.prepare(layout);
    await game.play(level);
    if (lap === 0) {
      loadMs = performance.now() - start;
      await nextFrame();
      await nextFrame();
      longestBlockMs = Math.max(0, ...blocks);
    }
    for (let step = 0; step + stepsPerFrame <= intents.length; step += stepsPerFrame) {
      await nextFrame();
      const begin = performance.now();
      for (const intent of intents.slice(step, step + stepsPerFrame)) {
        world.update(FIXED_STEP_SECONDS, intent);
      }
      renderer.render(1);
      const sent = performance.now();
      // Ler um ponto obriga a esperar a placa: sem isto, o tempo dela ficaria de fora.
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      report.cpuMs.push(sent - begin);
      report.totalMs.push(performance.now() - begin);
      report.drawCalls.push(renderer.stats.drawCalls);
      report.triangles.push(renderer.stats.triangles);
    }
    const { geometries, textures, programs } = renderer.stats;
    report.memory.push({ geometries, textures, programs, heapMb: heapMb(), videoMb: videoMb() });
    // O pedaço final, menor que um quadro medido: sem ele, a fase não terminaria.
    for (const intent of intents.slice(intents.length - (intents.length % stepsPerFrame))) {
      world.update(FIXED_STEP_SECONDS, intent);
    }
    await game.settle();
    if (game.state.current === 'playing') game.state.moveTo('paused');
    if (game.state.current === 'level_completed') game.state.moveTo('map');
    else await game.abandonLevel.execute();
  }
  observer.disconnect();
  world.close();
  return { loadMs, longestBlockMs, ...report };
}

declare global {
  interface Window {
    runPerf?: typeof runPerf;
  }
}
window.runPerf = runPerf;
