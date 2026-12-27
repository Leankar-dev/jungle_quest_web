import {
  QUALITY_OPTIONS,
  SENSITIVITY,
  type Settings,
  TEXT_SCALES,
  VOLUME_CHANNELS,
} from '@application/settings/Settings';
import { createButton } from '@presentation/components/Button';
import { createChoice } from '@presentation/components/Choice';
import { type Child, h } from '@presentation/components/dom';
import { type ModalOptions } from '@presentation/components/ModalWindow';
import { createSlider } from '@presentation/components/Slider';
import { createSwitch } from '@presentation/components/Switch';
import { texts } from '@presentation/i18n/texts';
import { KeyList } from './KeyList';

export interface FullscreenOption {
  readonly isOn: () => boolean;
  readonly toggle: () => void;
}

export interface OptionsWindowOptions {
  readonly settings: () => Settings;
  /** A escolha da pessoa ou, sem ela, a do sistema. */
  readonly reducedMotion: boolean;
  /** Nulo onde a página não pode ocupar a tela toda. */
  readonly fullscreen: FullscreenOption | null;
  /** Se este aparelho vibra. */
  readonly canVibrate: boolean;
  readonly onChange: (change: Partial<Settings>) => void;
  /** Nulo durante uma fase: apagar ali deixaria a partida sem sentido. */
  readonly onErase: (() => void) | null;
}

const ASSISTANCE_OPTIONS = ['extraHearts', 'noTimeLimit', 'slowGame'] as const;

const percent = (value: number) => texts.options.percent(Math.round(value * 100));

/** Cada mudança vale na hora; não há "Salvar" para esquecer. */
export function optionsWindow(options: OptionsWindowOptions): ModalOptions {
  const { settings, reducedMotion, fullscreen, canVibrate, onChange, onErase } = options;
  const words = texts.options;
  const { quality, textScale, volumes, sensitivity, invertY, keys } = settings();
  const { cameraFollowsTurns, cameraShake, vibration } = settings();

  return {
    title: words.title,
    wide: true,
    content: [
      section(
        words.sections.image,
        createChoice({
          label: words.quality,
          value: quality,
          options: QUALITY_OPTIONS.map((value) => ({ value, label: words.qualities[value] })),
          onChange: (value) => {
            onChange({ quality: value });
          },
        }),
        createChoice({
          label: words.textScale,
          value: textScale,
          options: TEXT_SCALES.map((value) => ({ value, label: percent(value) })),
          onChange: (value) => {
            onChange({ textScale: value });
          },
        }),
        fullscreen && fullscreenButton(fullscreen),
      ),
      section(
        words.sections.sound,
        ...VOLUME_CHANNELS.map((channel) =>
          createSlider({
            label: words.volumes[channel],
            min: 0,
            max: 1,
            step: 0.05,
            value: volumes[channel],
            format: percent,
            onChange: (value) => {
              onChange({ volumes: { ...settings().volumes, [channel]: value } });
            },
          }),
        ),
      ),
      section(
        words.sections.camera,
        createSlider({
          label: words.sensitivity,
          ...SENSITIVITY,
          value: sensitivity,
          format: percent,
          onChange: (value) => {
            onChange({ sensitivity: value });
          },
        }),
        createSwitch(words.invertY, invertY, (value) => {
          onChange({ invertY: value });
        }),
        createSwitch(words.cameraFollowsTurns, cameraFollowsTurns, (value) => {
          onChange({ cameraFollowsTurns: value });
        }),
        createSwitch(words.cameraShake, cameraShake, (value) => {
          onChange({ cameraShake: value });
        }),
        createSwitch(words.reducedMotion, reducedMotion, (value) => {
          onChange({ reducedMotion: value });
        }),
        canVibrate
          ? createSwitch(words.vibration, vibration, (value) => {
              onChange({ vibration: value });
            })
          : null,
      ),
      section(
        words.sections.assistance,
        h('p', {}, words.assistance.hint),
        ...ASSISTANCE_OPTIONS.map((name) =>
          createSwitch(words.assistance[name], settings().assistance[name], (value) => {
            onChange({ assistance: { ...settings().assistance, [name]: value } });
          }),
        ),
        h('p', { class: 'options__note' }, words.assistance.whenItStarts),
      ),
      section(
        words.sections.keys,
        new KeyList(keys, (value) => {
          onChange({ keys: value });
        }).element,
      ),
      section(
        words.sections.progress,
        onErase
          ? createButton({ label: words.erase, kind: 'danger', onClick: onErase })
          : h('p', {}, words.eraseUnavailable),
      ),
    ],
  };
}

function fullscreenButton({ isOn, toggle }: FullscreenOption): HTMLButtonElement {
  const button = createButton({ label: '', onClick: toggle });
  const showState = () => {
    // A janela pode já ter fechado: aí não há mais o que atualizar.
    if (!button.isConnected) document.removeEventListener('fullscreenchange', showState);
    button.textContent = isOn() ? texts.options.exitFullscreen : texts.options.enterFullscreen;
  };
  // O Esc também sai da tela cheia, sem passar por este botão.
  document.addEventListener('fullscreenchange', showState);
  showState();
  return button;
}

export interface EraseOptions {
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/** O foco começa em "Manter": um Enter distraído não apaga nada. */
export function eraseWindow({ onConfirm, onCancel }: EraseOptions): ModalOptions {
  const words = texts.options;
  return {
    title: words.eraseTitle,
    content: [
      h('p', {}, words.eraseMessage),
      h(
        'div',
        { class: 'actions' },
        createButton({
          label: words.eraseCancel,
          kind: 'primary',
          autofocus: true,
          onClick: onCancel,
        }),
        createButton({ label: words.eraseConfirm, kind: 'danger', onClick: onConfirm }),
      ),
    ],
  };
}

const section = (title: string, ...fields: readonly Child[]): HTMLElement =>
  h('section', { class: 'options' }, h('h3', {}, title), ...fields);
