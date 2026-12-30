import { NoToneMapping, PCFShadowMap, PerspectiveCamera, WebGLRenderer } from 'three';
import { type RendererPort } from '@application/ports/RendererPort';
import { type LevelId } from '@domain/shared/ids';
import { AdaptiveResolution } from './AdaptiveResolution';
import { type ThreeAssetLoader } from './assets/threeAssets';
import { GraphicsContext, orAborted } from './GraphicsContext';
import { PostProcessing } from './post/PostProcessing';
import { chooseQuality, maxTextureSize, QUALITY, type QualityLevel } from './quality';
import { readHardware } from './readHardware';
import { type Stage, type StageContext } from './scene/Stage';
import { warmUp } from './scene/warmUp';

export interface ThreeRendererOptions {
  readonly container: HTMLElement;
  readonly assets: ThreeAssetLoader;
  /** Monta a cena de uma fase. O renderer não sabe o que há nela. */
  readonly createStage: (id: LevelId, context: StageContext) => Promise<Stage>;
  /** Falha fora de uma chamada direta, como ao remontar a cena após perder o contexto. */
  readonly onError: (error: unknown) => void;
}

export interface RenderStats {
  readonly drawCalls: number;
  readonly triangles: number;
  readonly geometries: number;
  readonly textures: number;
  /** Shaders compilados. */
  readonly programs: number;
}

export type RenderFeature = 'occlusion' | 'fog' | 'skyLight';

/** Depois de a aba dormir, o vento não dá um salto. */
const MAX_DELTA_SECONDS = 0.1;

export class ThreeRenderer implements RendererPort {
  readonly camera = new PerspectiveCamera(55, 1, 0.1, 400);
  /** Vento, água e animações acompanham a velocidade do jogo. */
  speed = 1;
  /** Lado máximo das texturas neste aparelho; nulo se ele aguenta as originais. */
  readonly textureLimit: number | null;
  private readonly renderer: WebGLRenderer;
  private readonly graphics: GraphicsContext;
  private readonly resizeObserver: ResizeObserver;
  private readonly disabled = new Set<RenderFeature>();
  private readonly suggested: QualityLevel;
  private quality: QualityLevel;
  private calm = false;
  private readonly resolution = new AdaptiveResolution();
  private adaptive = false;
  private current: { id: LevelId; stage: Stage; post: PostProcessing } | null = null;
  /** Aumenta a cada pedido: uma fase que terminar de carregar atrasada é descartada. */
  private loadTicket = 0;
  private lastRenderMs = performance.now();
  private lastAlpha = 1;

  constructor(private readonly options: ThreeRendererOptions) {
    // antialias desligado: o SMAA, no pós-processamento, cuida das bordas.
    this.renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    // Um quadro tem vários passos; sem isto, os números seriam só os do último.
    this.renderer.info.autoReset = false;
    const hardware = readHardware(this.renderer.getContext());
    this.suggested = chooseQuality(hardware);
    this.textureLimit = maxTextureSize(hardware);
    this.quality = this.suggested;

    const { domElement } = this.renderer;
    domElement.className = 'game-canvas';
    this.graphics = new GraphicsContext({
      isLost: () => this.renderer.getContext().isContextLost(),
      isHidden: () => document.hidden,
      wait: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
    });
    domElement.addEventListener('webglcontextlost', this.handleContextLost);
    domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
    options.container.append(domElement);

    this.resizeObserver = new ResizeObserver(() => {
      this.resize();
    });
    this.resizeObserver.observe(options.container);
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  /** O que esta placa de vídeo costuma aguentar. */
  get suggestedQuality(): QualityLevel {
    return this.suggested;
  }

  get qualityLevel(): QualityLevel {
    return this.quality;
  }

  get stats(): RenderStats {
    const { render, memory, programs } = this.renderer.info;
    return {
      drawCalls: render.calls,
      triangles: render.triangles,
      geometries: memory.geometries,
      textures: memory.textures,
      programs: programs?.length ?? 0,
    };
  }

  async loadLevel(id: LevelId, onProgress: (fraction: number) => void): Promise<void> {
    this.unloadLevel();
    const ticket = this.loadTicket;
    await this.graphics.run((lost) => this.buildLevel(id, ticket, onProgress, lost));
  }

  private async buildLevel(
    id: LevelId,
    ticket: number,
    onProgress: (fraction: number) => void,
    lost: AbortSignal,
  ): Promise<void> {
    if (ticket !== this.loadTicket) return;
    const { renderer, camera } = this;
    const { assets, createStage } = this.options;
    const stage = await createStage(id, { renderer, assets, camera, onProgress });
    if (ticket !== this.loadTicket) {
      stage.dispose();
      return;
    }

    let post: PostProcessing;
    try {
      lost.throwIfAborted();
      renderer.toneMappingExposure = stage.theme.exposure;
      stage.applyQuality(QUALITY[this.quality]);
      // As listas de plantas e a posição do sol, que decidem o que é preparado.
      stage.update(0, 1);
      const isCancelled = () => lost.aborted || ticket !== this.loadTicket;
      await orAborted(warmUp(renderer, stage.scene, camera, isCancelled), lost);
      if (ticket !== this.loadTicket) {
        stage.dispose();
        return;
      }
      post = new PostProcessing(renderer, stage.scene, camera, stage.theme.heat);
    } catch (error) {
      stage.dispose();
      throw error;
    }

    this.current = { id, stage, post };
    stage.applyCalm(this.calm);
    this.current.post.setCalm(this.calm);
    for (const feature of this.disabled) this.applyFeature(feature, false);
    this.setQuality(this.quality);
    // O que o aquecimento não alcança, como a sombra, se prepara neste quadro, e não no jogo.
    this.draw(1);
    this.lastRenderMs = performance.now();
    this.resolution.startOver();
  }

  unloadLevel(): void {
    this.loadTicket++;
    this.current?.post.dispose();
    this.current?.stage.dispose();
    this.current = null;
    this.renderer.renderLists.dispose();
  }

  render(alpha: number): void {
    const now = performance.now();
    const elapsed = (now - this.lastRenderMs) / 1000;
    this.lastRenderMs = now;
    this.draw(alpha, Math.min(elapsed, MAX_DELTA_SECONDS) * this.speed);
    // Um intervalo enorme é a aba que dormiu, e não a placa que cansou.
    if (!this.adaptive || elapsed > MAX_DELTA_SECONDS) return;
    if (this.resolution.measure(elapsed)) this.resize();
  }

  private draw(alpha: number, delta = 0): void {
    this.lastAlpha = alpha;
    if (!this.current || this.renderer.getContext().isContextLost()) return;
    this.renderer.info.reset();
    this.current.stage.update(delta, alpha);
    this.current.post.render(delta);
  }

  setQuality(level: QualityLevel): void {
    this.quality = level;
    this.current?.stage.applyQuality(QUALITY[level]);
    this.current?.post.applyQuality(QUALITY[level]);
    this.resize();
  }

  /** Muda a resolução sozinho para manter 60 quadros por segundo, ou o ritmo do monitor. Desligado, volta ao normal. */
  setAdaptive(adaptive: boolean): void {
    if (adaptive === this.adaptive) return;
    this.adaptive = adaptive;
    const { scale } = this.resolution;
    this.resolution.reset();
    if (scale !== 1) this.resize();
  }

  /** "Menos movimento". Vale para esta cena e as próximas. */
  setCalm(calm: boolean): void {
    if (calm === this.calm) return;
    this.calm = calm;
    this.current?.stage.applyCalm(calm);
    this.current?.post.setCalm(calm);
  }

  setFeature(feature: RenderFeature, enabled: boolean): void {
    if (enabled) this.disabled.delete(feature);
    else this.disabled.add(feature);
    this.applyFeature(feature, enabled);
  }

  dispose(): void {
    this.unloadLevel();
    this.resizeObserver.disconnect();
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.renderer.dispose();
    this.canvas.remove();
  }

  private applyFeature(feature: RenderFeature, enabled: boolean): void {
    if (!this.current) return;
    const { stage, post } = this.current;
    switch (feature) {
      case 'occlusion':
        post.setOcclusion(enabled);
        break;
      case 'fog':
        stage.setFog(enabled);
        break;
      case 'skyLight':
        stage.setSkyLight(enabled);
        break;
    }
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.options.container;
    if (width === 0 || height === 0) return;
    const { maxPixelRatio } = QUALITY[this.quality];
    const ratio = Math.min(window.devicePixelRatio, maxPixelRatio);
    this.renderer.setPixelRatio(ratio * this.resolution.scale);
    this.renderer.setSize(width, height);
    this.current?.post.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    // Mudar o tamanho apaga a tela; redesenhar já evita um quadro preto.
    this.draw(this.lastAlpha);
  }

  /** Com a cena aberta, só a volta da placa salva a imagem: se ela não vier, é preciso avisar. */
  private readonly handleContextLost = (): void => {
    this.graphics.noteLoss();
    if (this.current) this.graphics.whenReady().catch(this.options.onError);
  };

  /** O sistema pode tomar a placa de vídeo (outro programa, suspensão). O céu precisa ser refeito. */
  private readonly handleContextRestored = (): void => {
    if (!this.current) return;
    this.loadLevel(this.current.id, () => undefined).catch(this.options.onError);
  };
}
