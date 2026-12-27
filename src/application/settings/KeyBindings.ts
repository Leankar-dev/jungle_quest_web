export const KEY_ACTIONS = [
  'forward',
  'back',
  'left',
  'right',
  'lookLeft',
  'lookRight',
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
  lookLeft: 'KeyQ',
  lookRight: 'KeyE',
  jump: 'Space',
  attack: 'KeyJ',
  sprint: 'ShiftLeft',
  pause: 'KeyP',
};

/** Sempre valem, além da escolhida: ninguém fica preso com um teclado mal configurado. */
export const FIXED_KEYS: Readonly<Record<KeyAction, readonly string[]>> = {
  forward: ['ArrowUp'],
  back: ['ArrowDown'],
  // Só com as setas dá para ir a qualquer lugar: as dos lados viram, as outras andam.
  left: [],
  right: [],
  lookLeft: ['ArrowLeft'],
  lookRight: ['ArrowRight'],
  jump: [],
  attack: ['MouseLeft'],
  sprint: ['ShiftRight'],
  pause: ['Escape'],
};

const FIXED = new Set(Object.values(FIXED_KEYS).flat());
/** Teclas do navegador, do sistema ou da navegação nos menus. */
const TAKEN = /^(Tab|Enter|NumpadEnter|F\d+|Meta.*|Control.*|Alt.*|ContextMenu|CapsLock|)$/;

export const isBindable = (code: string): boolean => !FIXED.has(code) && !TAKEN.test(code);

const LETTERS = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ', (letter) => `Key${letter}`);

/**
 * Dá tecla às ações que ainda não existiam quando a pessoa salvou as dela: a original ou, se já
 * estiver em uso, a primeira letra livre. As que ela escolheu ficam como estão.
 */
export function completeKeys(saved: Partial<KeyBindings>): KeyBindings {
  const used = new Set(Object.values(saved));
  const keys: Record<KeyAction, string> = { ...DEFAULT_KEYS, ...saved };
  for (const action of KEY_ACTIONS) {
    if (saved[action] !== undefined) continue;
    keys[action] =
      [DEFAULT_KEYS[action], ...LETTERS].find((code) => !used.has(code)) ?? DEFAULT_KEYS[action];
    used.add(keys[action]);
  }
  return keys;
}

/** Se a tecla já é de outra ação, as duas trocam: nenhuma fica sem tecla. */
export function rebind(keys: KeyBindings, action: KeyAction, code: string): KeyBindings {
  if (!isBindable(code)) return keys;
  const other = KEY_ACTIONS.find((candidate) => keys[candidate] === code);
  return { ...keys, ...(other ? { [other]: keys[action] } : {}), [action]: code };
}
