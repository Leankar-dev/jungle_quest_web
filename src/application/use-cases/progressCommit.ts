import { type AchievementId } from '@domain/achievements/AchievementId';
import { findNewAchievements } from '@domain/achievements/achievements';
import { type PlayerProgress } from '@domain/progress/PlayerProgress';
import { type Deps } from './UseCaseDeps';

type SaveDeps = Deps<'events' | 'session' | 'repository'>;

/** Salvar pode falhar (disco cheio, por exemplo). O jogo continua, e o jogador é avisado. */
export async function saveProgress({ events, session, repository }: SaveDeps): Promise<void> {
  try {
    await repository.save(session.progress);
  } catch (cause) {
    events.publish({ type: 'SaveFailed', cause });
  }
}

/**
 * Passo comum a concluir, perder e abandonar: atualiza o progresso, concede conquistas e salva.
 * O progresso muda antes do `await`, então nada se perde se outra ação vier em seguida.
 */
export async function commitProgress(
  deps: SaveDeps,
  progress: PlayerProgress,
): Promise<readonly AchievementId[]> {
  const earned = findNewAchievements(progress);
  deps.session.progress = progress.grantAchievements(earned);
  await saveProgress(deps);
  return earned;
}

export function announceAchievements(
  { events }: Deps<'events'>,
  earned: readonly AchievementId[],
): void {
  for (const id of earned) events.publish({ type: 'AchievementUnlocked', id });
}
