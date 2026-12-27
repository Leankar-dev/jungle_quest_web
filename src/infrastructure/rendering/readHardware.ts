import { type Hardware } from './quality';

type Gl = WebGLRenderingContext | WebGL2RenderingContext;

/** Nulo se o navegador não conta, ou se não há WebGL. */
export function readGpuName(gl: Gl | null): string | null {
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  const name: unknown = info ? gl?.getParameter(info.UNMASKED_RENDERER_WEBGL) : null;
  return typeof name === 'string' ? name : null;
}

export function readHardware(gl: Gl): Hardware {
  const memory: unknown = 'deviceMemory' in navigator ? navigator.deviceMemory : null;
  return {
    cores: navigator.hardwareConcurrency,
    memoryGb: typeof memory === 'number' ? memory : null,
    // Tela de toque como ponteiro principal: celular ou tablet, não um notebook com toque.
    touch: window.matchMedia('(pointer: coarse)').matches,
    gpu: readGpuName(gl),
  };
}
