import { type Hardware } from './quality';

export function readHardware(gl: WebGLRenderingContext | WebGL2RenderingContext): Hardware {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu: unknown = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : null;
  const memory: unknown = 'deviceMemory' in navigator ? navigator.deviceMemory : null;
  return {
    cores: navigator.hardwareConcurrency,
    memoryGb: typeof memory === 'number' ? memory : null,
    // Tela de toque como ponteiro principal: celular ou tablet, não um notebook com toque.
    touch: window.matchMedia('(pointer: coarse)').matches,
    gpu: typeof gpu === 'string' ? gpu : null,
  };
}
