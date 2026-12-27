import { type SettingsRepository } from '@application/ports/SettingsRepository';
import {
  completeKeys,
  DEFAULT_KEYS,
  isBindable,
  KEY_ACTIONS,
  type KeyBindings,
} from '@application/settings/KeyBindings';
import {
  DEFAULT_SETTINGS,
  QUALITY_OPTIONS,
  SENSITIVITY,
  type Settings,
  TEXT_SCALES,
  VOLUME_CHANNELS,
} from '@application/settings/Settings';

const KEY = 'jungle-quest:settings';

/**
 * As opções ficam no localStorage, e não no IndexedDB do progresso: a leitura é imediata, então
 * o tamanho do texto já vale no primeiro desenho da página.
 */
export class LocalSettingsRepository implements SettingsRepository {
  /** Função porque só ler `window.localStorage` já pode falhar em modo privado. */
  constructor(private readonly getStorage: () => Pick<Storage, 'getItem' | 'setItem'>) {}

  load(): Settings {
    try {
      return parseSettings(JSON.parse(this.getStorage().getItem(KEY) ?? 'null'));
    } catch {
      // Ilegível: são só preferências, então o padrão resolve.
      return DEFAULT_SETTINGS;
    }
  }

  save(settings: Settings): void {
    this.getStorage().setItem(KEY, JSON.stringify(settings));
  }
}

/** Cada campo é conferido sozinho: um valor estranho não derruba os outros. */
export function parseSettings(raw: unknown): Settings {
  const saved = fieldsOf(raw);
  const volumes = fieldsOf(saved.volumes);
  const assistance = fieldsOf(saved.assistance);
  const { reducedMotion, sensitivity } = saved;
  return {
    quality: oneOf(QUALITY_OPTIONS, saved.quality, DEFAULT_SETTINGS.quality),
    volumes: {
      ...DEFAULT_SETTINGS.volumes,
      ...Object.fromEntries(
        VOLUME_CHANNELS.map((channel) => [
          channel,
          within(volumes[channel], 0, 1) ?? DEFAULT_SETTINGS.volumes[channel],
        ]),
      ),
    },
    sensitivity:
      within(sensitivity, SENSITIVITY.min, SENSITIVITY.max) ?? DEFAULT_SETTINGS.sensitivity,
    invertY: flag(saved.invertY, DEFAULT_SETTINGS.invertY),
    cameraFollowsTurns: flag(saved.cameraFollowsTurns, DEFAULT_SETTINGS.cameraFollowsTurns),
    cameraShake: flag(saved.cameraShake, DEFAULT_SETTINGS.cameraShake),
    reducedMotion: typeof reducedMotion === 'boolean' ? reducedMotion : null,
    textScale: oneOf(TEXT_SCALES, saved.textScale, DEFAULT_SETTINGS.textScale),
    vibration: flag(saved.vibration, DEFAULT_SETTINGS.vibration),
    assistance: {
      extraHearts: flag(assistance.extraHearts, false),
      noTimeLimit: flag(assistance.noTimeLimit, false),
      slowGame: flag(assistance.slowGame, false),
    },
    keys: parseKeys(saved.keys),
  };
}

/** Teclas são um conjunto: duas ações na mesma tecla tornariam uma delas impossível. */
function parseKeys(raw: unknown): KeyBindings {
  const saved = fieldsOf(raw);
  const actions = KEY_ACTIONS.filter((action) => action in saved);
  const codes = actions.map((action) => saved[action]);
  const valid = codes.every((code) => typeof code === 'string' && isBindable(code));
  if (!valid || new Set(codes).size !== codes.length) return DEFAULT_KEYS;
  return completeKeys(Object.fromEntries(actions.map((action, i) => [action, codes[i]])));
}

function fieldsOf(value: unknown): Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

const oneOf = <T>(options: readonly T[], value: unknown, fallback: T): T =>
  options.find((option) => option === value) ?? fallback;

const flag = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;

const within = (value: unknown, min: number, max: number): number | null =>
  typeof value === 'number' && value >= min && value <= max ? value : null;
