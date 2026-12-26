import { type LevelLoadError } from '@application/ports/LevelRepository';
import { type TransitionError } from '@application/systems/GameStateMachine';
import { type Assistance, NO_ASSISTANCE } from '@domain/level/Assistance';
import { isLevelUnlocked } from '@domain/progress/UnlockPolicy';
import { type LevelId } from '@domain/shared/ids';
import { err, ok, type Result } from '@domain/shared/Result';
import { closeAttempt } from './progressCommit';
import { type Deps } from './UseCaseDeps';

export type StartLevelError = LevelLoadError | TransitionError | 'level_locked';

export class StartLevel {
  constructor(
    private readonly deps: Deps<'events' | 'session' | 'state' | 'levels' | 'scene' | 'repository'>,
    /** Consultada a cada tentativa: a pessoa pode ligar uma ajuda entre uma e outra. */
    private readonly assistance: () => Assistance = () => NO_ASSISTANCE,
  ) {}

  async execute(id: LevelId): Promise<Result<void, StartLevelError>> {
    const { events, session, state, levels, scene } = this.deps;
    if (!isLevelUnlocked(id, session.progress)) return err('level_locked');
    const loading = state.moveTo('loading');
    if (!loading.ok) return loading;

    try {
      // Recomeçar pela pausa: a tentativa aberta termina aqui.
      if (session.attempt) await closeAttempt(this.deps, session.attempt);
      const level = await levels.get(id);
      if (!level.ok) {
        state.moveTo('map');
        return level;
      }
      // O relógio só começa com o cenário pronto.
      await scene.prepare(level.value);
      session.begin(level.value, this.assistance());
    } catch (error) {
      // Sem isto, o jogador ficaria preso na tela de carregamento.
      state.moveTo('map');
      throw error;
    }

    state.moveTo('playing');
    events.publish({ type: 'LevelStarted', levelId: id });
    return ok(undefined);
  }
}
