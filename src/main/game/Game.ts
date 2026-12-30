import { type LevelIssue, type LevelLayout } from '@application/levels/LevelLayout';
import { GameLoop } from '@application/loop/GameLoop';
import { buildWorldMap } from '@application/queries/worldMap';
import { Emitters } from '@application/systems/audio/Emitters';
import { startTitleMusic } from '@application/systems/audio/Music';
import { connectLevelFlow } from '@application/systems/LevelFlow';
import { VOLUME_CHANNELS } from '@application/settings/Settings';
import { AbandonLevel } from '@application/use-cases/AbandonLevel';
import { CompleteLevel } from '@application/use-cases/CompleteLevel';
import { FailLevel } from '@application/use-cases/FailLevel';
import { StartLevel } from '@application/use-cases/StartLevel';
import { speedWith } from '@domain/level/Assistance';
import { FRAGMENTS_PER_LEVEL } from '@domain/level/LevelDefinition';
import { type LevelResult } from '@domain/level/LevelResult';
import { isLevelUnlocked } from '@domain/progress/UnlockPolicy';
import { type LevelId } from '@domain/shared/ids';
import { type HowlerAudio } from '@infrastructure/audio/HowlerAudio';
import { BrowserInput } from '@infrastructure/input/BrowserInput';
import { TouchReader } from '@infrastructure/input/TouchReader';
import { connectVibration, findVibration } from '@infrastructure/input/Vibration';
import { JsonLevelRepository } from '@infrastructure/levels/JsonLevelRepository';
import { assetUrl } from '@main/config';
import { createErrorScreen } from '@main/ui/createErrorScreen';
import { type GameUi } from '@main/ui/GameUi';
import { h } from '@presentation/components/dom';
import { describeJourney, describeObjective, describeStarResults } from '@presentation/describe';
import { type DevPanel } from '@presentation/dev/DevPanel';
import { formatTime } from '@presentation/formatTime';
import { ControlsHint } from '@presentation/hud/ControlsHint';
import { Hud } from '@presentation/hud/Hud';
import { HudPresenter } from '@presentation/hud/HudPresenter';
import { TouchControls } from '@presentation/hud/TouchControls';
import { texts } from '@presentation/i18n/texts';
import { EndingScreen } from '@presentation/screens/EndingScreen';
import { type ErrorKind } from '@presentation/screens/ErrorScreen';
import { GameOverScreen } from '@presentation/screens/GameOverScreen';
import { LoadingScreen } from '@presentation/screens/LoadingScreen';
import { MapScreen } from '@presentation/screens/MapScreen';
import { ResultScreen } from '@presentation/screens/ResultScreen';
import { pauseWindow } from '@presentation/windows/pauseWindow';
import { createAudio } from './createAudio';
import { createWorld } from './createWorld';
import { createDevPanel, listenForDebugKey } from './devTools';
import { type GameServices } from './GameServices';
import { type LevelWorld } from './LevelWorld';
import { createFrames } from './testMode';

/** O fim da campanha. */
const LAST_LEVEL: LevelId = 'volcano-boss';
const MAX_ISSUES_SHOWN = 5;
/** Tempo para ler os controles no começo de uma fase ainda não vencida. */
const HINT_SECONDS = 10;

/** Liga regras, física, imagem e telas da partida. */
export class Game {
  private readonly world: LevelWorld;
  private readonly loop: GameLoop;
  private readonly input: BrowserInput;
  private readonly hud: Hud;
  private readonly hint: ControlsHint;
  private readonly touch: TouchControls;
  private readonly audio: HowlerAudio;
  private readonly emitters: Emitters;
  private readonly devPanel: DevPanel | null;
  private readonly startLevel: StartLevel;
  private readonly abandonLevel: AbandonLevel;
  private readonly invalid = new Map<LevelId, readonly LevelIssue[]>();
  private readonly levels = new JsonLevelRepository((id, issues) => {
    this.invalid.set(id, issues);
    const list = issues.map(({ path, message }) => `  ${path}: ${message}`).join('\n');
    console.error(`Fase ${id} inválida:\n${list}`);
  });
  private layouts: Promise<ReadonlyMap<LevelId, LevelLayout>> | null = null;
  /** A vitória que espera a cena final terminar para mostrar o resultado. */
  private victory: LevelResult | null = null;
  private loading: LoadingScreen | null = null;
  private lastPlayed: LevelId | null = null;
  /** Aumenta a cada tela pedida: uma que ficar pronta atrasada é descartada. */
  private ticket = 0;

  constructor(
    private readonly services: GameServices,
    private readonly ui: GameUi,
  ) {
    const container = h('div', { class: 'game-stage', 'aria-hidden': 'true' });
    ui.stage.append(container);
    this.world = createWorld(services, {
      container,
      onProgress: (fraction) => this.loading?.setProgress(fraction),
      onError: (error) => {
        // Atrás do menu, a floresta é só enfeite: o fundo em CSS assume o lugar dela.
        if (services.state.current === 'menu') this.dropForest(error);
        else this.showCrash('loadError', error);
      },
    });
    const { events, session, settings } = services;
    this.hud = new Hud(ui.stage, assetUrl);
    new HudPresenter(events, session, this.hud);
    this.hint = new ControlsHint(ui.stage);
    this.touch = new TouchControls(ui.stage);
    this.input = new BrowserInput(
      this.world.renderer.canvas,
      () => settings.current.keys,
      new TouchReader(ui.stage, (stick) => {
        this.touch.showStick(stick);
      }),
      () => {
        this.showDevice();
      },
    );
    this.showDevice();
    connectVibration(
      events,
      () => settings.current.vibration && this.input.device === 'touch',
      findVibration(),
    );
    this.devPanel = createDevPanel(ui.stage, this.world);
    if (import.meta.env.DEV) listenForDebugKey(this.world);

    const deps = { ...services, levels: this.levels };
    this.startLevel = new StartLevel(
      { ...deps, scene: this.world },
      () => settings.current.assistance,
    );
    this.abandonLevel = new AbandonLevel(deps);
    const frames = createFrames(services, this.world);
    this.loop = new GameLoop({
      scheduler: frames.scheduler,
      update: (deltaSeconds) => {
        this.attempt(() => {
          this.update(deltaSeconds);
        });
      },
      render: (alpha) => {
        if (!frames.isDrawn()) return;
        this.attempt(() => {
          // Pausado, os dois instantes são o mesmo: sem isto, a imagem tremeria.
          this.world.renderer.render(services.state.current === 'paused' ? 1 : alpha);
          this.devPanel?.frame(this.world.renderer.stats);
        });
      },
    });
    connectLevelFlow({
      events,
      complete: new CompleteLevel(deps),
      fail: new FailLevel(deps),
      onError: (error) => {
        console.error('Falha ao encerrar a fase:', error);
      },
    });
    this.audio = createAudio(events, this.world);
    this.emitters = new Emitters(events, this.audio);
    settings.follow(({ quality, volumes, sensitivity, invertY, assistance, ...camera }) => {
      for (const channel of VOLUME_CHANNELS) this.audio.setVolume(channel, volumes[channel]);
      const { renderer } = this.world;
      renderer.setCalm(this.ui.reducedMotion);
      this.loop.speed = renderer.speed = speedWith(assistance);
      const level = quality === 'auto' ? renderer.suggestedQuality : quality;
      // Só quando muda: refazer sombras a cada passo de uma barra travaria a tela.
      if (level !== renderer.qualityLevel) renderer.setQuality(level);
      // Quem escolheu um nível recebe exatamente ele, sem ajuste nenhum.
      renderer.setAdaptive(quality === 'auto');
      this.world.setCamera({
        sensitivity,
        invertY,
        followsTurns: camera.cameraFollowsTurns,
        shakeEnabled: camera.cameraShake && !this.ui.reducedMotion,
      });
      this.updateHint();
      if (services.state.current === 'menu') this.moveTitle();
    });
    this.connectStates();
    if (services.state.current === 'menu') {
      // O menu já estava na tela quando este arquivo chegou: a mudança de estado passou sem ele.
      startTitleMusic(this.audio);
      void this.showForest();
    }
  }

  /** Carrega a fase e entra nela. Também recomeça a que está aberta. */
  async play(id: LevelId): Promise<void> {
    this.ticket++;
    this.victory = null;
    this.lastPlayed = id;
    this.loop.stop();
    this.ui.modals.closeAll();
    this.input.setEnabled(false);
    this.hud.setVisible(false);
    const { tips } = texts.loading;
    const tip = tips[Math.floor(Math.random() * tips.length)] ?? '';
    this.loading = new LoadingScreen({ title: texts.levels[id], tip });
    this.ui.screens.show(this.loading);
    try {
      const started = await this.startLevel.execute(id);
      if (!started.ok && started.error === 'level_invalid') this.showInvalid(id);
    } catch (error) {
      console.error('Falha ao carregar a fase:', error);
      this.ticket++;
      this.ui.screens.show(createErrorScreen('loadError', error, () => void this.play(id)));
    }
  }

  /** Um erro no meio da partida congelaria a imagem sem explicação. */
  private attempt(work: () => void): void {
    try {
      work();
    } catch (error) {
      this.showCrash('gameError', error);
    }
  }

  private showCrash(kind: ErrorKind, error: unknown): void {
    console.error('O jogo parou:', error);
    this.loop.stop();
    this.leaveControls();
    this.hud.setVisible(false);
    this.ui.modals.closeAll();
    this.ui.screens.show(
      createErrorScreen(kind, error, () => {
        window.location.reload();
      }),
    );
  }

  private update(deltaSeconds: number): void {
    const { state } = this.services;
    const intent = this.input.read(deltaSeconds);
    if (intent.pause) state.moveTo('paused');
    if (state.current !== 'paused' && state.current !== 'menu') {
      this.world.update(deltaSeconds, intent);
      this.hearScenery();
    }
    const { victory } = this;
    if (!victory || this.world.isEnding) return;
    this.victory = null;
    if (victory.levelId === LAST_LEVEL) this.showEnding(victory);
    else void this.showResult(victory);
  }

  private hearScenery(): void {
    const { state } = this.services;
    const { scenery } = this.world;
    const isHeard = state.current === 'playing' || state.current === 'level_completed';
    if (scenery && isHeard) this.emitters.update(scenery);
  }

  private connectStates(): void {
    const { events, state, session } = this.services;
    events.on('GameStateChanged', ({ to }) => {
      if (to === 'playing') this.enterLevel();
      else this.leaveControls();
      if (to === 'paused') this.showPause();
      if (to === 'map') void this.showMap();
      if (to === 'menu') void this.showForest();
    });
    events.on('LevelStarted', ({ levelId }) => {
      this.hint.setVisible(!session.progress.isCompleted(levelId));
      // Quem trocou de aba durante o carregamento não deve voltar já apanhando.
      if (document.hidden) state.moveTo('paused');
    });
    events.on('ClockTicked', ({ seconds }) => {
      if (seconds >= HINT_SECONDS) this.hint.setVisible(false);
    });
    events.on('LevelCompleted', ({ result }) => {
      this.hud.setVisible(false);
      this.victory = result;
    });
    events.on('LevelFailed', ({ levelId, reason }) => {
      this.hud.setVisible(false);
      this.ui.screens.show(
        new GameOverScreen({
          reason,
          onRetry: () => void this.play(levelId),
          onMap: () => state.moveTo('map'),
        }),
      );
    });
    events.on('ProgressReset', () => {
      this.lastPlayed = null;
      if (state.current === 'map') void this.showMap();
    });
    document.addEventListener('visibilitychange', () => {
      this.audio.setMuted(document.hidden);
      // Fora da partida a mudança é recusada, e nada acontece.
      if (document.hidden) state.moveTo('paused');
    });
  }

  private enterLevel(): void {
    this.ui.modals.closeAll();
    this.ui.screens.clear();
    this.hud.setVisible(true);
    this.input.setEnabled(true);
    this.input.captureMouse();
    this.showDevice();
    this.loop.start();
  }

  private leaveControls(): void {
    this.input.setEnabled(false);
    this.input.freeMouse();
    this.touch.setVisible(false);
    this.hint.setVisible(false);
  }

  private updateHint(): void {
    this.hint.show(this.input.device, this.services.settings.current.keys);
  }

  /** Os controles na tela só existem para quem usa o dedo. */
  private showDevice(): void {
    const { device } = this.input;
    document.documentElement.dataset.input = device;
    this.touch.setVisible(device === 'touch' && this.services.state.current === 'playing');
    this.updateHint();
  }

  /** A abertura já está na tela: a floresta aparece atrás dela quando ficar pronta. */
  private async showForest(): Promise<void> {
    const { state } = this.services;
    const { dataset } = document.documentElement;
    delete dataset.backdrop;
    this.loop.stop();
    try {
      await this.world.showTitle();
      if (state.current !== 'menu') return;
      dataset.backdrop = 'live';
      this.moveTitle();
    } catch (error) {
      this.dropForest(error);
    }
  }

  /** O fundo em CSS continua: sem a floresta, o menu funciona igual. */
  private dropForest(error: unknown): void {
    console.warn('A floresta da abertura não carregou:', error);
    // Se outra tela já abriu, o laço e o fundo são dela.
    if (this.services.state.current !== 'menu') return;
    this.loop.stop();
    delete document.documentElement.dataset.backdrop;
  }

  /** Com "menos movimento", a floresta fica como uma fotografia. */
  private moveTitle(): void {
    if (document.documentElement.dataset.backdrop !== 'live') return;
    if (this.ui.reducedMotion) this.loop.stop();
    else this.loop.start();
  }

  private async showMap(): Promise<void> {
    const ticket = ++this.ticket;
    const { state, session } = this.services;
    this.loop.stop();
    this.ui.modals.closeAll();
    this.hud.setVisible(false);
    const layouts = await this.loadLayouts();
    // Enquanto os dados chegavam, outra tela pode ter aberto.
    if (ticket !== this.ticket) return;
    this.world.close();
    this.ui.screens.show(
      new MapScreen({
        assetUrl,
        worlds: buildWorldMap(session.progress, layouts),
        // Voltou sem vencer: a mesma fase. Venceu: a próxima, sugerida pelo mapa.
        selected:
          this.lastPlayed && !session.progress.isCompleted(this.lastPlayed)
            ? this.lastPlayed
            : null,
        onPlay: (id) => void this.play(id),
        onBack: () => state.moveTo('menu'),
        onAchievements: this.ui.openAchievements,
        onOptions: this.ui.openOptions,
      }),
    );
  }

  private loadLayouts(): Promise<ReadonlyMap<LevelId, LevelLayout>> {
    this.layouts ??= Promise.all(
      this.levels.available.map(async (id) => [id, await this.levels.get(id)] as const),
    ).then(
      (entries) =>
        new Map(entries.flatMap(([id, level]) => (level.ok ? [[id, level.value] as const] : []))),
    );
    return this.layouts;
  }

  private showInvalid(id: LevelId): void {
    const issues = this.invalid.get(id) ?? [];
    this.ui.modals.open({
      title: texts.invalidLevel,
      wide: true,
      content: issues
        .slice(0, MAX_ISSUES_SHOWN)
        .map(({ path, message }) => h('p', {}, `${path}: ${message}`)),
    });
  }

  private showPause(): void {
    const { state, session } = this.services;
    const { attempt } = session;
    if (!attempt) return;
    const { run } = attempt;
    const { hud } = texts;
    this.ui.modals.open(
      pauseWindow({
        situation: [
          describeObjective(run),
          ...(run.definition.objective.type === 'defeat_boss'
            ? []
            : [hud.fragments(run.fragments, FRAGMENTS_PER_LEVEL)]),
          hud.time(formatTime(run.elapsedSeconds)),
        ],
        onResume: () => state.moveTo('playing'),
        onRestart: () => void this.play(run.definition.id),
        onOptions: this.ui.openOptions,
        onLeave: () => {
          this.abandonLevel.execute().catch((error: unknown) => {
            console.error('Falha ao sair da fase:', error);
          });
        },
      }),
    );
  }

  /** Vencer o último chefe encerra a história; o resultado da fase vem depois. */
  private showEnding(result: LevelResult): void {
    this.ui.screens.show(
      new EndingScreen({
        facts: describeJourney(this.services.session.progress),
        onContinue: () => void this.showResult(result),
        onCredits: this.ui.openCredits,
      }),
    );
  }

  private async showResult(result: LevelResult): Promise<void> {
    const { state, session } = this.services;
    const layouts = await this.loadLayouts();
    const { levelId } = result;
    const layout = layouts.get(levelId);
    if (!layout || state.current !== 'level_completed') return;
    const { available } = this.levels;
    const following = available[available.indexOf(levelId) + 1];
    this.ui.screens.show(
      new ResultScreen({
        assetUrl,
        levelName: texts.levels[levelId],
        stars: describeStarResults(layout, result, session.progress.starsOf(levelId)),
        onNext:
          following && isLevelUnlocked(following, session.progress)
            ? () => void this.play(following)
            : null,
        onAgain: () => void this.play(levelId),
        onMap: () => state.moveTo('map'),
      }),
    );
  }
}
