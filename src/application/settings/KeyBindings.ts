export const KEY_ACTIONS = [
  'forward',
  'back',
  'left',
  'right',
  'jump',
  'attack',
  'sprint',
  'pause',
] as const;
export type KeyAction = (typeof KEY_ACTIONS)[number];

/** A tecla escolhida para cada ação. O valor é a posição no teclado (`KeyboardEvent.code`). */
export type KeyBindings = Readonly<Record<KeyAction, string>>;

export const DEFAULT_KEYS: KeyBindings = {
  forward: 'KeyW',
  back: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  attack: 'KeyJ',
  sprint: 'ShiftLeft',
  pause: 'KeyP',
};

/** Sempre valem, além da escolhida: ninguém fica preso com um teclado mal configurado. */
export const FIXED_KEYS: Readonly<Record<KeyAction, readonly string[]>> = {
  forward: ['ArrowUp'],
  back: ['ArrowDown'],
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  jump: [],
  attack: ['MouseLeft'],
  sprint: ['ShiftRight'],
  pause: ['Escape'],
};

const FIXED = new Set(Object.values(FIXED_KEYS).flat());
/** Teclas do navegador, do sistema ou da navegação nos menus. */
const TAKEN = /^(Tab|Enter|NumpadEnter|F\d+|Meta.*|Control.*|Alt.*|ContextMenu|CapsLock|)$/;

export const isBindable = (code: string): boolean => !FIXED.has(code) && !TAKEN.test(code);

/** Se a tecla já é de outra ação, as duas trocam: nenhuma fica sem tecla. */
export function rebind(keys: KeyBindings, action: KeyAction, code: string): KeyBindings {
  if (!isBindable(code)) return keys;
  const other = KEY_ACTIONS.find((candidate) => keys[candidate] === code);
  return { ...keys, ...(other ? { [other]: keys[action] } : {}), [action]: code };
}
