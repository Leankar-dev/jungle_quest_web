import { focusFirst } from '@presentation/navigation/focusFirst';
import { Screen } from './Screen';

/** A fase acaba no meio da ação: sem esta espera, o pulo seguinte escolheria um botão. */
const GUARD_MS = 700;

/** Base das telas que surgem sobre a partida: resultado e fim de jogo. */
export abstract class OutcomeScreen extends Screen {
  private guard: ReturnType<typeof setTimeout> | undefined;

  override mount(root: HTMLElement): void {
    this.element.inert = true;
    root.append(this.element);
    this.guard = setTimeout(() => {
      this.element.inert = false;
      focusFirst(this.element);
    }, GUARD_MS);
  }

  override unmount(): void {
    clearTimeout(this.guard);
    super.unmount();
  }
}
