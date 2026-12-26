import { type LevelLayout } from '@application/levels/LevelLayout';
import { FIXED_STEP_SECONDS } from '@application/loop/GameLoop';
import { type PlayerIntent } from '@application/ports/InputPort';
import { type LevelScene } from '@application/ports/LevelScene';
import { LevelPlay, type LevelPlayOptions } from '@application/systems/LevelPlay';
import { type CameraView } from '@application/systems/player/CameraRig';
import { buildColliders } from '@infrastructure/levels/buildColliders';
import { RapierPhysics } from '@infrastructure/physics/RapierPhysics';
import { createAssetLoader } from '@infrastructure/rendering/assets/threeAssets';
import { CombatDebugView } from '@infrastructure/rendering/debug/CombatDebugView';
import {
  type DebugFactory,
  createLevelStage,
} from '@infrastructure/rendering/levels/createLevelStage';
import { ThreeRenderer } from '@infrastructure/rendering/ThreeRenderer';
import { assetUrl } from '@main/config';

export interface LevelWorldOptions {
  readonly container: HTMLElement;
  readonly onProgress: (fraction: number) => void;
  readonly onError: (error: unknown) => void;
}

interface Current {
  readonly layout: LevelLayout;
  readonly physics: RapierPhysics;
  readonly play: LevelPlay;
}

type PlayParts = Omit<LevelPlayOptions, 'layout' | 'physics'>;

/** A fase aberta: física, regras e imagem, sempre criadas e descartadas juntas. */
export class LevelWorld implements LevelScene {
  readonly renderer: ThreeRenderer;
  /** Vista de raio X (F3, só em desenvolvimento). */
  debug = false;
  private current: Current | null = null;

  constructor(
    private readonly options: LevelWorldOptions,
    private readonly parts: PlayParts,
  ) {
    this.renderer = new ThreeRenderer({
      container: options.container,
      assets: createAssetLoader(assetUrl),
      createStage: (_id, context) => {
        if (!this.current) throw new Error('Nenhuma fase aberta');
        const { layout, play } = this.current;
        return createLevelStage(context, layout, play, parts.events, this.debugFactory());
      },
      onError: options.onError,
    });
  }

  async prepare(layout: LevelLayout): Promise<void> {
    this.close();
    const physics = await RapierPhysics.create();
    buildColliders(physics, layout);
    // O Rapier só enxerga o que foi adicionado depois do primeiro passo.
    physics.step(FIXED_STEP_SECONDS);
    this.current = { layout, physics, play: new LevelPlay({ ...this.parts, layout, physics }) };
    try {
      await this.renderer.loadLevel(layout.id, this.options.onProgress);
    } catch (error) {
      this.close();
      throw error;
    }
  }

  /** De onde se ouve a fase; nulo se não há fase aberta. */
  get listener(): CameraView | null {
    return this.current?.play.player.camera.view ?? null;
  }

  update(deltaSeconds: number, intent: PlayerIntent): void {
    this.current?.play.update(deltaSeconds, intent);
  }

  close(): void {
    this.renderer.unloadLevel();
    this.current?.play.dispose();
    this.current?.physics.dispose();
    this.current = null;
  }

  /** Na versão publicada, a condição é sempre falsa e a vista nem entra no arquivo final. */
  private debugFactory(): DebugFactory | undefined {
    const { current } = this;
    if (!import.meta.env.DEV || !current) return undefined;
    return (scene, view) =>
      new CombatDebugView(scene, view, {
        isOn: () => this.debug,
        colliderLines: () => current.physics.debugLines(),
        attackSeconds: () => current.play.player.attack?.seconds ?? null,
      });
  }
}
