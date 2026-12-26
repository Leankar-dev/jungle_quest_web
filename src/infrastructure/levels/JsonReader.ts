import { type LevelIssue } from '@application/levels/LevelLayout';

/**
 * Lê um valor desconhecido lembrando o caminho até ele. Um erro não interrompe a leitura: anota e
 * devolve um valor qualquer, para que todos os problemas do arquivo apareçam de uma vez.
 * Só use o resultado se `issues` terminar vazia.
 */
export class JsonReader {
  constructor(
    private readonly value: unknown,
    private readonly path: string,
    private readonly issues: LevelIssue[],
  ) {}

  fail(message: string): void {
    this.issues.push({ path: this.path === '' ? '(arquivo)' : this.path, message });
  }

  /** Recusa campos que não estão na lista: quase sempre é um nome digitado errado. */
  object(fields: readonly string[]): (name: string) => JsonReader {
    const { value } = this;
    const isObject = typeof value === 'object' && value !== null && !Array.isArray(value);
    if (!isObject) this.fail(`esperava um objeto, recebeu ${describe(value)}`);
    const source: Readonly<Record<string, unknown>> = isObject ? { ...value } : {};
    for (const name of Object.keys(source)) {
      if (!fields.includes(name)) this.child(name, null).fail('campo desconhecido');
    }
    // Se nem objeto é, um erro por campo só esconderia o verdadeiro.
    return (name) =>
      isObject
        ? this.child(name, source[name])
        : new JsonReader(source[name], `${this.path}.${name}`, []);
  }

  get isMissing(): boolean {
    return this.value === undefined;
  }

  get isNull(): boolean {
    return this.value === null;
  }

  get isText(): boolean {
    return typeof this.value === 'string';
  }

  list<T>(read: (item: JsonReader) => T): T[] {
    if (!Array.isArray(this.value)) {
      this.fail(`esperava uma lista, recebeu ${describe(this.value)}`);
      return [];
    }
    return this.value.map((item: unknown, i) =>
      read(new JsonReader(item, `${this.path}[${String(i)}]`, this.issues)),
    );
  }

  /** Lista de números com tamanho fixo, como `[x, y, z]`. */
  numbers(names: readonly string[], min = -Infinity): number[] {
    if (!Array.isArray(this.value) || this.value.length !== names.length) {
      this.fail(`esperava [${names.join(', ')}], recebeu ${describe(this.value)}`);
      return names.map(() => 0);
    }
    return this.list((item) => item.number(min));
  }

  number(min = -Infinity, max = Infinity): number {
    const { value } = this;
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      this.fail(`esperava um número, recebeu ${describe(value)}`);
      return 0;
    }
    if (value < min || value > max) {
      const range =
        max === Infinity ? `a partir de ${String(min)}` : `de ${String(min)} a ${String(max)}`;
      this.fail(`esperava um número ${range}, recebeu ${String(value)}`);
    }
    return value;
  }

  integer(min: number): number {
    const value = this.number(min);
    if (!Number.isInteger(value)) this.fail(`esperava um inteiro, recebeu ${String(value)}`);
    return value;
  }

  boolean(): boolean {
    if (typeof this.value === 'boolean') return this.value;
    this.fail(`esperava true ou false, recebeu ${describe(this.value)}`);
    return false;
  }

  text(): string {
    if (typeof this.value === 'string' && this.value.trim() !== '') return this.value;
    this.fail(`esperava um texto, recebeu ${describe(this.value)}`);
    return '?';
  }

  oneOf<T extends string>(options: readonly [T, ...T[]]): T {
    const found = options.find((option) => option === this.value);
    if (found !== undefined) return found;
    this.fail(`esperava ${options.join(' | ')}, recebeu ${describe(this.value)}`);
    return options[0];
  }

  private child(name: string, value: unknown): JsonReader {
    return new JsonReader(value, this.path === '' ? name : `${this.path}.${name}`, this.issues);
  }
}

function describe(value: unknown): string {
  if (value === undefined) return 'nada';
  const text = JSON.stringify(value);
  return text.length > 60 ? `${text.slice(0, 57)}...` : text;
}
