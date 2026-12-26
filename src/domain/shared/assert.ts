// Quantidade inválida é erro de programação, não situação de jogo: por isso lança, em vez de Result.

export function assertCount(value: number, name: string, min = 0): void {
  if (!Number.isInteger(value) || value < min) {
    throw new RangeError(
      `${name} precisa ser um inteiro a partir de ${String(min)}: ${String(value)}`,
    );
  }
}

export function assertSeconds(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} precisa ser um tempo positivo em segundos: ${String(value)}`);
  }
}
