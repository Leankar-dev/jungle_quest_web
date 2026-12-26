import { GameLoop } from '@application/loop/GameLoop';
import { type LevelIssue } from '@application/levels/LevelLayout';
import { COMBAT_SOUNDS, connectCombatSounds } from '@application/systems/CombatSounds';
import { AttemptClock } from '@application/systems/AttemptClock';
import { GameStateMachine } from '@application/systems/GameStateMachine';
import { connectLevelFlow } from '@application/systems/LevelFlow';
import { AbandonLevel } from '@application/use-cases/AbandonLevel';
import { ActivateCheckpoint } from '@application/use-cases/ActivateCheckpoint';
import { CollectItem } from '@application/use-cases/CollectItem';
import { CompleteLevel } from '@application/use-cases/CompleteLevel';
import { DamagePlayer } from '@application/use-cases/DamagePlayer';
import { DefeatEnemy } from '@application/use-cases/DefeatEnemy';
import { FailLevel } from '@application/use-cases/FailLevel';
import { ReachGoal } from '@application/use-cases/ReachGoal';
import { RespawnPlayer } from '@application/use-cases/RespawnPlayer';
import { StartLevel } from '@application/use-cases/StartLevel';
import { FRAGMENTS_PER_LEVEL } from '@domain/level/LevelDefinition';
import { type LevelResult } from '@domain/level/LevelResult';
import { isLevelUnlocked } from '@domain/progress/UnlockPolicy';
import { type LevelId } from '@domain/shared/ids';
import { BrowserInput } from '@infrastructure/input/BrowserInput';
import { JsonLevelRepository } from '@infrastructure/levels/JsonLevelRepository';
import { HowlerEffects } from '@infrastructure/audio/HowlerEffects';
import { SystemRandom } from '@infrastructure/system/SystemRandom';
import { BrowserFrameScheduler } from '@infrastructure/system/BrowserFrameScheduler';
import { assetUrl } from '@main/config';
import { Dialog } from '@presentation/components/Dialog';
import { DevPanel } from '@presentation/dev/DevPanel';
import { formatTime } from '@presentation/formatTime';
import { Hud } from '@presentation/hud/Hud';
import { ptBR } from '@presentation/i18n/pt-BR';
import { showLevelListScreen } from '@presentation/screens/LevelListScreen';
import { LoadingScreen } from '@presentation/screens/LoadingScreen';
import { showLoadErrorScreen } from '@presentation/screens/LoadErrorScreen';
import { type GameServices } from './GameServices';
import { LevelWorld } from './LevelWorld';

const MAX_ISSUES_SHOWN = 5;
/** Tempo para ler os controles no começo de cada fase. */
const HELP_SECONDS = 10;

/** Liga regras, física, imagem e telas. É o único lugar que conhece todas as peças. */
export function startGame(root: HTMLElement, services: GameServices): void {
  const { events, session } = services;
  const container = document.createElement('div');
  container.className = 'game-stage';
  const help = document.createElement('p');
  help.className = 'demo-help';
  help.hidden = true;
  const overlay = document.createElement('div');
  root.replaceChildren(container, help);

  const state = new GameStateMachine(events);
  const invalid = new Map<LevelId, readonly LevelIssue[]>();
  const levels = new JsonLevelRepository((id, issues) => {
    invalid.set(id, issues);
    const list = issues.map(({ path, message }) => `  ${path}: ${message}`).join('\n');
    console.error(`Fase ${id} inválida:\n${list}`);
  });

  const deps = { ...services, state, levels };
  let loading: LoadingScreen | null = null;
  /** Aumenta a cada tela aberta: uma lista que terminar de carregar atrasada é descartada. */
  let screenTicket = 0;
  const world = new LevelWorld(
    {
      container,
      onProgress: (fraction) => loading?.setProgress(fraction),
      onError: (error) => {
        console.error('Falha ao remontar a cena:', error);
        loop.stop();
        showLoadErrorScreen(overlay, () => {
          window.location.reload();
        });
      },
    },
    {
      events,
      session,
      random: new SystemRandom(),
      clock: new AttemptClock(session),
      actions: {
        collectItem: new CollectItem(deps),
        activateCheckpoint: new ActivateCheckpoint(deps),
        damagePlayer: new DamagePlayer(deps),
        defeatEnemy: new DefeatEnemy(deps),
        reachGoal: new ReachGoal(deps),
        respawnPlayer: new RespawnPlayer(deps),
      },
    },
  );
  connectCombatSounds(events, new HowlerEffects(COMBAT_SOUNDS, assetUrl, () => world.listener));
  if (import.meta.env.DEV) listenForDebugKey(world);
  const startLevel = new StartLevel({ ...deps, scene: world });
  const abandonLevel = new AbandonLevel(deps);

  const hud = new Hud(root, (name) => assetUrl(`ui/icons/${name}.svg`));
  root.append(overlay);
  const dialog = new Dialog(root);
  const input = new BrowserInput(world.renderer.canvas, (device) => {
    help.textContent = ptBR.controls[device];
  });
  help.textContent = ptBR.controls.keyboard;
  const devPanel = createDevPanel(root, world);

  const loop = new GameLoop({
    scheduler: new BrowserFrameScheduler(),
    update: (deltaSeconds) => {
      const intent = input.read(deltaSeconds);
      // Fora da partida a mudança é recusada, e nada acontece.
      if (intent.pause) state.moveTo(state.current === 'paused' ? 'playing' : 'paused');
      if (state.current !== 'paused') world.update(deltaSeconds, intent);
    },
    render: (alpha) => {
      // Pausado, os dois instantes são o mesmo: sem isto, a imagem tremeria.
      world.renderer.render(state.current === 'paused' ? 1 : alpha);
      devPanel?.frame(world.renderer.stats);
      const { attempt } = session;
      if (!attempt) return;
      hud.show(attempt);
      help.hidden = attempt.run.elapsedSeconds > HELP_SECONDS;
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

  events.on('GameStateChanged', ({ from, to }) => {
    if (to !== 'playing') help.hidden = true;
    if (from === 'paused') dialog.close();
    if (from === 'paused' && to === 'playing') input.captureMouse();
    if (to === 'paused') {
      input.freeMouse();
      showPause();
    }
    if (to === 'map') void showLevels();
  });
  events.on('LevelCompleted', ({ result }) => {
    input.freeMouse();
    void showResult(result);
  });
  events.on('LevelFailed', ({ levelId }) => {
    input.freeMouse();
    hud.setVisible(false);
    dialog.show({
      title: ptBR.gameOver.title,
      lines: [ptBR.gameOver.message],
      actions: [
        { label: ptBR.gameOver.retry, onClick: () => void play(levelId) },
        { label: ptBR.result.levels, onClick: () => state.moveTo('map') },
      ],
    });
  });

  async function play(id: LevelId): Promise<void> {
    screenTicket++;
    loop.stop();
    dialog.close();
    loading = new LoadingScreen(overlay);
    try {
      const started = await startLevel.execute(id);
      if (!started.ok) {
        if (started.error === 'level_invalid') showInvalid(id);
        return;
      }
      overlay.replaceChildren();
      hud.setVisible(true);
      // Descarta o que foi apertado nos menus: um P antigo pausaria a fase ao abrir.
      input.read(0);
      loop.start();
      input.captureMouse();
    } catch (error) {
      console.error('Falha ao carregar a fase:', error);
      screenTicket++;
      showLoadErrorScreen(overlay, () => void play(id));
    }
  }

  async function showLevels(): Promise<void> {
    const ticket = ++screenTicket;
    loop.stop();
    world.close();
    dialog.close();
    hud.setVisible(false);
    const { progress } = session;
    const cards = await Promise.all(
      levels.available.map(async (id) => {
        const level = await levels.get(id);
        return {
          id,
          name: level.ok ? level.value.name : id,
          stars: progress.starsOf(id).count,
          unlocked: isLevelUnlocked(id, progress),
        };
      }),
    );
    // Enquanto a lista carregava, outra tela pode ter aberto.
    if (ticket === screenTicket) {
      showLevelListScreen(overlay, cards, (id) => void play(id));
    }
  }

  function showInvalid(id: LevelId): void {
    const issues = invalid.get(id) ?? [];
    dialog.show({
      title: ptBR.levels.invalidTitle,
      lines: issues.slice(0, MAX_ISSUES_SHOWN).map(({ path, message }) => `${path}: ${message}`),
      actions: [{ label: ptBR.result.levels, onClick: () => void showLevels() }],
    });
  }

  function showPause(): void {
    dialog.show({
      title: ptBR.pause.title,
      lines: [ptBR.controls.keyboard],
      actions: [
        { label: ptBR.pause.resume, onClick: () => state.moveTo('playing') },
        {
          label: ptBR.pause.leave,
          onClick: () => {
            abandonLevel.execute().catch((error: unknown) => {
              console.error('Falha ao sair da fase:', error);
            });
          },
        },
      ],
    });
  }

  async function showResult(result: LevelResult): Promise<void> {
    hud.setVisible(false);
    const { levelId, stars, seconds, fragments } = result;
    const level = await levels.get(levelId);
    if (!level.ok || state.current !== 'level_completed') return;
    const texts = ptBR.result;
    const line = (won: boolean, text: string) => (won ? texts.won(text) : texts.missed(text));
    const following = levels.available[levels.available.indexOf(levelId) + 1];
    dialog.show({
      title: texts.title,
      lines: [
        line(stars.completion, texts.completion),
        line(stars.exploration, texts.exploration(fragments, FRAGMENTS_PER_LEVEL)),
        line(
          stars.mastery,
          texts.mastery(formatTime(seconds), formatTime(level.value.targetSeconds)),
        ),
      ],
      actions: [
        ...(following && isLevelUnlocked(following, session.progress)
          ? [{ label: texts.next, onClick: () => void play(following) }]
          : []),
        { label: texts.again, onClick: () => void play(levelId) },
        { label: texts.levels, onClick: () => state.moveTo('map') },
      ],
    });
  }

  state.moveTo('menu');
  state.moveTo('map');
}

/** F3 liga e desliga a vista de colisores, golpes e visão dos inimigos. */
function listenForDebugKey(world: LevelWorld): void {
  window.addEventListener('keydown', (event) => {
    if (event.code !== 'F3') return;
    // No navegador, F3 abriria a busca na página.
    event.preventDefault();
    if (!event.repeat) world.debug = !world.debug;
  });
}

/** Números de desempenho durante a fase: abra com /?dev (só em desenvolvimento). */
function createDevPanel(root: HTMLElement, { renderer }: LevelWorld): DevPanel | null {
  if (!import.meta.env.DEV || !new URLSearchParams(window.location.search).has('dev')) return null;
  const panel = new DevPanel(root, {
    quality: renderer.qualityLevel,
    onQuality: (level) => {
      renderer.setQuality(level);
    },
    onFeature: (feature, enabled) => {
      renderer.setFeature(feature, enabled);
    },
    onReload: () => undefined,
  });
  panel.setBusy(false);
  return panel;
}
