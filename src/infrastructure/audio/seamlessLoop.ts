/**
 * Transforma um som com começo e fim em um que gira para sempre: o fim é dissolvido por cima do
 * começo. O resultado é mais curto, e a última amostra continua exatamente na primeira.
 */
export function seamlessLoop(samples: Float32Array, overlap: number): Float32Array<ArrayBuffer> {
  const blend = Math.min(overlap, Math.floor(samples.length / 2));
  const loop = new Float32Array(samples.length - blend);
  loop.set(samples.subarray(0, loop.length));
  for (let i = 0; i < blend; i++) {
    const t = i / blend;
    const start = samples[i] ?? 0;
    const end = samples[loop.length + i] ?? 0;
    // Raízes: com sons diferentes, somar em linha reta deixaria um buraco no meio.
    loop[i] = start * Math.sqrt(t) + end * Math.sqrt(1 - t);
  }
  return loop;
}
