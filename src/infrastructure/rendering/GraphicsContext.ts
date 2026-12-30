/** O sistema tomou a placa de vídeo e não a devolveu a tempo. */
export class GraphicsLostError extends Error {
  override readonly name = 'GraphicsLostError';

  constructor(options?: ErrorOptions) {
    super('O sistema retirou o acesso à placa de vídeo (contexto WebGL perdido)', options);
  }
}

const CHECK_MS = 250;
/** Cinco segundos com a página à vista: em segundo plano, o iPhone só devolve a placa na volta. */
const MAX_CHECKS = 20;

export interface GraphicsContextOptions {
  readonly isLost: () => boolean;
  readonly isHidden: () => boolean;
  readonly wait: (milliseconds: number) => Promise<void>;
}

/** Acompanha as perdas do contexto WebGL, comuns em celulares com pouca memória. */
export class GraphicsContext {
  private losses = 0;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly options: GraphicsContextOptions) {}

  /** Chame no evento `webglcontextlost`. */
  readonly noteLoss = (): void => {
    this.losses++;
    for (const listener of [...this.listeners]) listener();
  };

  /** Rejeita com GraphicsLostError se a placa não voltar. */
  async whenReady(): Promise<void> {
    let checks = 0;
    while (this.options.isLost()) {
      if (checks >= MAX_CHECKS) throw new GraphicsLostError();
      await this.options.wait(CHECK_MS);
      // Conta só o tempo à vista; congelada, a página soma no máximo uma espera.
      if (!this.options.isHidden()) checks++;
    }
  }

  /**
   * Faz um trabalho que depende da placa. Se ela se perder no meio, espera a volta e refaz uma vez:
   * o que já tinha sido enviado a ela não existe mais. `work` recebe um sinal, abortado na perda,
   * e precisa liberar o que criou quando falha.
   */
  async run<T>(work: (lost: AbortSignal) => Promise<T>): Promise<T> {
    await this.whenReady();
    try {
      return await this.attempt(work);
    } catch (error) {
      if (!(error instanceof GraphicsLostError)) throw error;
    }
    await this.whenReady();
    return this.attempt(work);
  }

  private async attempt<T>(work: (lost: AbortSignal) => Promise<T>): Promise<T> {
    const before = this.losses;
    const controller = new AbortController();
    const abort = () => {
      controller.abort(new GraphicsLostError());
    };
    this.listeners.add(abort);
    try {
      return await work(controller.signal);
    } catch (cause) {
      // Sem a placa, as bibliotecas quebram cada uma de um jeito: a causa verdadeira é a perda.
      const wasLost = this.losses !== before || this.options.isLost();
      if (wasLost && !(cause instanceof GraphicsLostError)) throw new GraphicsLostError({ cause });
      throw cause;
    } finally {
      this.listeners.delete(abort);
    }
  }
}

/** Espera `promise`, ou rejeita assim que o sinal for abortado. */
export function orAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => {
      reject(signal.reason as Error);
    };
    if (signal.aborted) abort();
    signal.addEventListener('abort', abort, { once: true });
    promise.then(resolve, reject).finally(() => {
      signal.removeEventListener('abort', abort);
    });
  });
}
