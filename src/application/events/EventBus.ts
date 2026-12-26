type Listener<E> = (event: E) => void;

/**
 * Quem publica não sabe quem escuta. O mapa `M` liga o nome de cada evento aos seus dados, então
 * escutar um evento inexistente ou ler um campo errado não compila.
 */
export class EventBus<M extends { [K in keyof M]: { readonly type: K } }> {
  private readonly listeners = new Map<keyof M, Set<{ readonly notify: Listener<never> }>>();

  constructor(private readonly onError: (error: unknown, event: M[keyof M]) => void) {}

  /** Devolve a função que cancela a escuta. Guarde-a e chame-a ao trocar de fase. */
  on<K extends keyof M>(type: K, listener: Listener<M[K]>): () => void {
    const registered = this.listeners.get(type) ?? new Set();
    this.listeners.set(type, registered);
    const entry = { notify: listener };
    registered.add(entry);
    return () => {
      registered.delete(entry);
    };
  }

  publish(event: M[keyof M]): void {
    // Seguro: a restrição de M garante que `type` é o nome do evento no mapa.
    const registered = this.listeners.get(event.type as keyof M);
    if (!registered) return;
    // Cópia: um ouvinte pode registrar ou cancelar outros durante a entrega.
    for (const entry of [...registered]) {
      if (!registered.has(entry)) continue;
      try {
        // Seguro: on() só guarda sob `type` ouvintes daquele mesmo evento.
        (entry.notify as Listener<M[keyof M]>)(event);
      } catch (error) {
        this.onError(error, event);
      }
    }
  }
}
