import {
  type LoadedProgress,
  type ProgressRepository,
} from '@application/ports/ProgressRepository';
import { StarRating } from '@domain/level/StarRating';
import { PlayerProgress } from '@domain/progress/PlayerProgress';
import { LEVEL_IDS } from '@domain/shared/ids';

/** Duas estrelas: as especiais pedem seis das nove do mundo. */
const COMPLETED = { stars: new StarRating(true, true, false), seconds: 999 };

/** Todas as fases abertas, só na memória: o progresso de verdade não é lido nem alterado. */
class FreePlayRepository implements ProgressRepository {
  private progress = new PlayerProgress({
    ...PlayerProgress.empty().data,
    levels: new Map(LEVEL_IDS.map((id) => [id, COMPLETED])),
  });

  load(): Promise<LoadedProgress> {
    return Promise.resolve({ progress: this.progress, origin: 'saved' });
  }

  save(progress: PlayerProgress): Promise<void> {
    this.progress = progress;
    return Promise.resolve();
  }
}

/** Para conferir qualquer fase sem jogar as anteriores: abra com /?livre (só em desenvolvimento). */
export function createFreePlay(): ProgressRepository | null {
  if (!import.meta.env.DEV || !new URLSearchParams(window.location.search).has('livre'))
    return null;
  return new FreePlayRepository();
}
