import {
  BufferGeometry,
  DepthTexture,
  FloatType,
  Mesh,
  type PerspectiveCamera,
  RedFormat,
  type Scene,
  ShaderMaterial,
  Vector2,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { type QualitySettings } from '../quality';
import { type StageContent } from './Stage';

/** Antes de toda transparência, inclusive a do véu da tempestade. */
const FIRST = -1000;

/**
 * A distância de tudo que é sólido, para o que é transparente se dissolver perto das superfícies.
 * Ninguém pode ler a profundidade em que está desenhando, então ela é copiada no meio do quadro:
 * depois dos sólidos e antes da primeira transparência. É esse o papel da malha vazia.
 */
export class SceneDepth implements StageContent {
  /** Some estes a um ShaderMaterial, junto com `SOFT_EDGE`. */
  readonly uniforms: {
    readonly sceneDepth: { readonly value: DepthTexture };
    readonly depthSize: { readonly value: Vector2 };
    readonly depthRange: { readonly value: Vector2 };
    readonly hasDepth: { value: number };
  };
  private readonly target: WebGLRenderTarget;
  private readonly geometry = new BufferGeometry();
  private readonly material = new ShaderMaterial({ transparent: true, depthWrite: false });
  private readonly probe = new Mesh(this.geometry, this.material);

  constructor(scene: Scene, camera: PerspectiveCamera) {
    // Mesmo formato que o EffectComposer usa: a cópia exige formatos iguais.
    const depthTexture = new DepthTexture(1, 1, FloatType);
    this.target = new WebGLRenderTarget(1, 1, { depthTexture, format: RedFormat });
    this.uniforms = {
      sceneDepth: { value: depthTexture },
      depthSize: { value: new Vector2(1, 1) },
      depthRange: { value: new Vector2(camera.near, camera.far) },
      hasDepth: { value: 0 },
    };
    this.probe.frustumCulled = false;
    this.probe.renderOrder = FIRST;
    this.probe.onBeforeRender = (renderer) => {
      this.capture(renderer);
    };
    scene.add(this.probe);
  }

  applyQuality({ softEdges }: QualitySettings): void {
    this.probe.visible = softEdges;
    if (!softEdges) this.uniforms.hasDepth.value = 0;
  }

  dispose(): void {
    this.probe.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
    this.target.depthTexture?.dispose();
    this.target.dispose();
  }

  private capture(renderer: WebGLRenderer): void {
    const source = renderer.getRenderTarget();
    const { depthTexture } = this.target;
    if (!source?.depthTexture || !depthTexture) return;
    const { width, height } = source;
    if (this.target.width !== width || this.target.height !== height) {
      this.target.setSize(width, height);
      renderer.initRenderTarget(this.target);
      this.uniforms.depthSize.value.set(width, height);
    }
    renderer.copyTextureToTexture(source.depthTexture, depthTexture);
    // A cópia solta o alvo em que o quadro estava sendo desenhado.
    renderer.setRenderTarget(source);
    this.uniforms.hasDepth.value = 1;
  }
}

/** `softEdge(viewZ, metros)`: 0 encostado em uma superfície, 1 a partir daquela distância. */
export const SOFT_EDGE = /* glsl */ `
  uniform highp sampler2D sceneDepth;
  uniform vec2 depthSize;
  uniform vec2 depthRange;
  uniform float hasDepth;
  float softEdge(float viewZ, float meters) {
    if (hasDepth < 0.5) return 1.0;
    float depth = texture2D(sceneDepth, gl_FragCoord.xy / depthSize).r;
    float near = depthRange.x;
    float far = depthRange.y;
    float solid = near * far / ((far - near) * depth - far);
    return clamp((viewZ - solid) / meters, 0.0, 1.0);
  }
`;
