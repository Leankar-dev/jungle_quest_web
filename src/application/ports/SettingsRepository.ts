import { type Settings } from '@application/settings/Settings';

export interface SettingsRepository {
  /** Nunca falha: o que não der para ler vem com o valor padrão. */
  load(): Settings;
  save(settings: Settings): void;
}
