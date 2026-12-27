import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_KEYS, isBindable, rebind } from '@application/settings/KeyBindings';
import { DEFAULT_SETTINGS, type Settings } from '@application/settings/Settings';
import { SettingsStore } from '@application/settings/SettingsStore';
import { LocalSettingsRepository } from '@infrastructure/persistence/LocalSettingsRepository';

function createStorage(initial: string | null = null) {
  let saved = initial;
  return {
    getItem: () => saved,
    setItem: (_key: string, value: string) => {
      saved = value;
    },
  };
}
const load = (raw: unknown) =>
  new LocalSettingsRepository(() => createStorage(JSON.stringify(raw))).load();

describe('Teclas', () => {
  it('trocar para uma tecla em uso inverte as duas: nenhuma ação fica sem tecla', () => {
    const keys = rebind(DEFAULT_KEYS, 'jump', 'KeyJ');
    expect([keys.jump, keys.attack]).toEqual(['KeyJ', 'Space']);
    expect(rebind(DEFAULT_KEYS, 'jump', 'KeyK')).toEqual({ ...DEFAULT_KEYS, jump: 'KeyK' });
    expect(rebind(DEFAULT_KEYS, 'jump', 'Space')).toEqual(DEFAULT_KEYS);
  });

  it('recusa as reservadas', () => {
    for (const code of ['Escape', 'ArrowUp', 'Tab', 'Enter', 'F5', '']) {
      expect(isBindable(code)).toBe(false);
      expect(rebind(DEFAULT_KEYS, 'jump', code)).toBe(DEFAULT_KEYS);
    }
  });
});

describe('Opções salvas', () => {
  it('o que foi mudado volta na próxima visita', () => {
    const storage = createStorage();
    const create = () => new SettingsStore(new LocalSettingsRepository(() => storage), vi.fn());
    const change: Partial<Settings> = {
      quality: 'low',
      volumes: { music: 0, effects: 0.4, ambience: 1, interface: 0.3 },
      textScale: 1.5,
      reducedMotion: false,
      keys: rebind(DEFAULT_KEYS, 'jump', 'KeyK'),
    };
    create().change(change);
    expect(create().current).toEqual({ ...DEFAULT_SETTINGS, ...change });
  });

  it('avisa quem segue, até cancelar', () => {
    const store = new SettingsStore({ load: () => DEFAULT_SETTINGS, save: vi.fn() }, vi.fn());
    const seen: number[] = [];
    const cancel = store.follow(({ sensitivity }) => seen.push(sensitivity));
    store.change({ sensitivity: 2 });
    cancel();
    store.change({ sensitivity: 0.5 });
    expect(seen).toEqual([1, 2]);
  });

  it('sem poder salvar, a opção vale mesmo assim', () => {
    const onError = vi.fn();
    const save = () => {
      throw new Error('cheio');
    };
    const store = new SettingsStore({ load: () => DEFAULT_SETTINGS, save }, onError);
    store.change({ invertY: true });
    expect(store.current.invertY).toBe(true);
    expect(onError).toHaveBeenCalledOnce();
  });

  it('um campo estragado volta ao padrão sem levar os outros', () => {
    expect(load({ quality: 'ultra', volumes: { music: 7, effects: 0.2 }, invertY: true })).toEqual({
      ...DEFAULT_SETTINGS,
      volumes: { ...DEFAULT_SETTINGS.volumes, effects: 0.2 },
      invertY: true,
    });
    expect(load({ keys: { ...DEFAULT_KEYS, jump: 'KeyW' } }).keys).toEqual(DEFAULT_KEYS);
    expect(load(null)).toEqual(DEFAULT_SETTINGS);
  });

  it('teclas salvas antes de existirem as de olhar continuam valendo', () => {
    const { lookLeft, lookRight, ...older } = DEFAULT_KEYS;
    expect(load({ keys: { ...older, attack: 'KeyK' } }).keys).toEqual({
      ...DEFAULT_KEYS,
      attack: 'KeyK',
    });
    const { keys } = load({ keys: { ...older, attack: lookLeft, sprint: lookRight } });
    expect([keys.attack, keys.sprint]).toEqual([lookLeft, lookRight]);
    expect(new Set(Object.values(keys)).size).toBe(Object.keys(DEFAULT_KEYS).length);
  });

  it('armazenamento bloqueado ou ilegível não impede o jogo de abrir', () => {
    const blocked = () => {
      throw new Error('modo privado');
    };
    expect(new LocalSettingsRepository(blocked).load()).toEqual(DEFAULT_SETTINGS);
    expect(new LocalSettingsRepository(() => createStorage('{')).load()).toEqual(DEFAULT_SETTINGS);
  });

  it('a assistência volta na próxima visita, e um valor estranho nela conta como desligado', () => {
    const assistance = { extraHearts: true, noTimeLimit: true, slowGame: false };
    expect(load({ assistance }).assistance).toEqual(assistance);
    expect(load({ assistance: { slowGame: 'sim' } }).assistance).toEqual(
      DEFAULT_SETTINGS.assistance,
    );
  });
});
