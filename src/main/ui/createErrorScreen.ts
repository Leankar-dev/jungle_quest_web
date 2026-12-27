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
  return new ErrorScreen({
    // Sem WebGL 2, qualquer outra explicação mandaria a pessoa procurar no lugar errado.
    kind: gl ? kind : 'noWebgl',
    details,
    onRetry,
    copy: (text) => navigator.clipboard.writeText(text),
  });
}
