import { type EntityId } from '@domain/shared/ids';

/**
 * A lâmina fica dez passos dentro do inimigo; sem memória, um golpe só tiraria toda a vida dele.
 * Cada golpe novo (`entry` diferente) começa com a lista vazia.
 */
export class Strike {
  private entry: number | null = null;
  private readonly struck = new Set<EntityId>();

  /** Verdadeiro só na primeira vez que este golpe encontra este alvo. */
  hits(entry: number, target: EntityId): boolean {
    if (entry !== this.entry) {
      this.entry = entry;
      this.struck.clear();
    }
    if (this.struck.has(target)) return false;
    this.struck.add(target);
    return true;
  }
}
