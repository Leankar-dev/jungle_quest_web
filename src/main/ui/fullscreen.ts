/** Falso no iPhone, onde a página não pode ocupar a tela toda (instalado, o jogo já ocupa). */
export const canGoFullscreen = (): boolean => document.fullscreenEnabled;

export const isFullscreen = (): boolean => document.fullscreenElement !== null;

export async function toggleFullscreen(): Promise<void> {
  try {
    if (isFullscreen()) {
      await document.exitFullscreen();
      return;
    }
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    const { orientation } = screen;
    // Só o Android deita a tela sozinho; os outros recusam, e o aviso de girar continua valendo.
    if ('lock' in orientation && typeof orientation.lock === 'function') {
      await (orientation.lock as (type: string) => Promise<void>)('landscape').catch(
        () => undefined,
      );
    }
  } catch (error) {
    console.warn('O navegador recusou a tela cheia:', error);
  }
}
