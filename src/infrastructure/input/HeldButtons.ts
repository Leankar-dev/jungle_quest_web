/** Botões apertados agora, mais os que foram apertados e soltos entre duas leituras. */
export class HeldButtons {
  private readonly held = new Set<string>();
  private readonly pressedSinceRead = new Set<string>();

  press(name: string): void {
    this.held.add(name);
    this.pressedSinceRead.add(name);
  }

  release(name: string): void {
    this.held.delete(name);
  }

  /** Aperta e solta. */
  tap(name: string): void {
    this.pressedSinceRead.add(name);
  }

  isDown(name: string): boolean {
    return this.held.has(name) || this.pressedSinceRead.has(name);
  }

  /** Só na primeira leitura depois de apertar. */
  wasPressed(name: string): boolean {
    return this.pressedSinceRead.has(name);
  }

  endRead(): void {
    this.pressedSinceRead.clear();
  }

  clear(): void {
    this.held.clear();
    this.pressedSinceRead.clear();
  }
}
