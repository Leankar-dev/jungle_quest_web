import { GraphicsLostError } from '@infrastructure/rendering/GraphicsContext';
import { readGpuName } from '@infrastructure/rendering/readHardware';
import { describeError } from '@presentation/describeError';
import { type ErrorKind, ErrorScreen } from '@presentation/screens/ErrorScreen';

/** A tela de erro com os detalhes deste aparelho, prontos para copiar. Nada é enviado. */
export function createErrorScreen(
  kind: ErrorKind,
  error: unknown,
  onRetry: () => void,
): ErrorScreen {
  const gl = document.createElement('canvas').getContext('webgl2');
  const { innerWidth, innerHeight, devicePixelRatio } = window;
  const details = describeError(error, {
    version: import.meta.env.VITE_VERSION,
    browser: navigator.userAgent,
    gpu: gl ? (readGpuName(gl) ?? 'não informada') : null,
    screen: `${String(innerWidth)} × ${String(innerHeight)}, densidade ${String(devicePixelRatio)}`,
  });
  // Devolve já o contexto desta consulta: o navegador permite poucos, e o jogo vai precisar de um.
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  const isLost = error instanceof GraphicsLostError;
  return new ErrorScreen({
    // Sem WebGL 2, qualquer outra explicação mandaria a pessoa procurar no lugar errado.
    kind: isLost ? 'graphicsLost' : gl ? kind : 'noWebgl',
    details,
    // A placa não volta para esta página: só abrir outra devolve o contexto.
    onRetry: isLost
      ? () => {
          window.location.reload();
        }
      : onRetry,
    copy: (text) => navigator.clipboard.writeText(text),
  });
}
