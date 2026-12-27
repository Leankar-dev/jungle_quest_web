import { ResetProgress } from '@application/use-cases/ResetProgress';
import { achievementStatuses } from '@domain/achievements/achievements';
import { GamepadMenu } from '@infrastructure/input/GamepadMenu';
import { readGamepads } from '@infrastructure/input/readGamepads';
import { findVibration } from '@infrastructure/input/Vibration';
import { BrowserFrameScheduler } from '@infrastructure/system/BrowserFrameScheduler';
import { assetUrl } from '@main/config';
import { type GameServices } from '@main/game/GameServices';
import { ModalStack } from '@presentation/components/ModalStack';
import { showNotice } from '@presentation/components/Notice';
import { Toasts } from '@presentation/components/Toasts';
import { h } from '@presentation/components/dom';
import { texts } from '@presentation/i18n/texts';
import { MenuNavigator, type MenuTarget } from '@presentation/navigation/MenuNavigator';
import { ScreenHost } from '@presentation/screens/Screen';
import { applySettings } from '@presentation/styles/applySettings';
import { achievementsWindow } from '@presentation/windows/achievementsWindow';
import { creditsWindow } from '@presentation/windows/creditsWindow';
import { eraseWindow, optionsWindow } from '@presentation/windows/optionsWindow';

import { canGoFullscreen, isFullscreen, toggleFullscreen } from './fullscreen';

/** As peças de interface que existem antes, durante e depois de uma fase. */
export class GameUi {
  readonly screens: ScreenHost;
  readonly modals: ModalStack;
  /** Atrás das telas: a cena 3D e o HUD. */
  readonly stage = h('div');
  private readonly systemMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  constructor(
    root: HTMLElement,
    private readonly services: GameServices,
  ) {
    const overlay = h('div');
    root.replaceChildren(this.stage, overlay);
    this.screens = new ScreenHost(overlay);
    this.modals = new ModalStack(root);
    const { events, settings } = services;

    const toasts = new Toasts(root, assetUrl);
    events.on('AchievementUnlocked', ({ id }) => {
      toasts.showAchievement(id);
    });
    settings.follow((current) => {
      applySettings(current, this.reducedMotion);
    });
    this.systemMotion.addEventListener('change', () => {
      // Nada mudou nas opções, mas quem as segue precisa consultar o sistema de novo.
      settings.change({});
    });
    this.connectNavigation();
  }

  /** A escolha feita no jogo vale mais que a do sistema. */
  get reducedMotion(): boolean {
    return this.services.settings.current.reducedMotion ?? this.systemMotion.matches;
  }

  readonly openAchievements = (): void => {
    this.modals.open(
      achievementsWindow(assetUrl, achievementStatuses(this.services.session.progress)),
    );
  };

  readonly openCredits = (): void => {
    this.modals.open(creditsWindow(assetUrl));
  };

  readonly openOptions = (): void => {
    const { settings, session } = this.services;
    this.modals.open(
      optionsWindow({
        settings: () => settings.current,
        reducedMotion: this.reducedMotion,
        canVibrate: findVibration() !== null && navigator.maxTouchPoints > 0,
        fullscreen: canGoFullscreen()
          ? { isOn: isFullscreen, toggle: () => void toggleFullscreen() }
          : null,
        onChange: (change) => {
          settings.change(change);
        },
        onErase: session.attempt
          ? null
          : () => {
              this.confirmErase();
            },
      }),
    );
  };

  private confirmErase(): void {
    const confirm = this.modals.open(
      eraseWindow({
        onCancel: () => {
          confirm.dismiss();
        },
        onConfirm: () => void this.erase(),
      }),
    );
  }

  private async erase(): Promise<void> {
    this.modals.closeAll();
    const erased = await new ResetProgress(this.services).execute();
    if (erased.ok) showNotice(document.body, texts.options.erased);
  }

  private connectNavigation(): void {
    const navigator = new MenuNavigator(() => this.menuInFront());
    const gamepad = new GamepadMenu(() => readGamepads());
    const scheduler = new BrowserFrameScheduler();
    // Laço próprio: nos menus, o da partida está parado.
    const poll = (timeMs: number) => {
      for (const command of gamepad.read(timeMs, navigator.isActive)) navigator.run(command);
      scheduler.request(poll);
    };
    scheduler.request(poll);
  }

  private menuInFront(): MenuTarget | null {
    const window = this.modals.top;
    if (window) {
      return {
        root: window.element,
        back: () => {
          window.dismiss();
        },
      };
    }
    const screen = this.screens.current;
    if (!screen) return null;
    return {
      root: screen.root,
      back: () => {
        screen.back();
      },
    };
  }
}
