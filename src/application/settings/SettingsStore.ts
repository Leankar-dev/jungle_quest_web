import { type SettingsRepository } from '@application/ports/SettingsRepository';
import { type Settings } from './Settings';

type Listener = (settings: Settings) => void;

/** As opções que valem agora. Toda mudança é salva e avisada na hora: não há botão "Aplicar". */
export class SettingsStore {
  private settings: Settings;
  private readonly listeners = new Set<Listener>();

  constructor(
    private readonly repository: SettingsRepository,
    private readonly onSaveError: (cause: unknown) => void,
  ) {
    this.settings = repository.load();
  }

  get current(): Settings {
    return this.settings;
  }

  change(change: Partial<Settings>): void {
    this.settings = { ...this.settings, ...change };
    for (const listener of this.listeners) listener(this.settings);
    try {
      this.repository.save(this.settings);
    } catch (cause) {
      // Sem espaço ou em modo privado, a opção vale até fechar a página.
      this.onSaveError(cause);
    }
  }

  /** Avisa já com o valor atual e a cada mudança. Devolve a função que cancela. */
  follow(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.settings);
    return () => {
      this.listeners.delete(listener);
    };
  }
}
