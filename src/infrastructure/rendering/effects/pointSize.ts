import { type PerspectiveCamera, type Points, type ShaderMaterial } from 'three';

/** Pontos têm tamanho em pixels; isto dá quantos pixels tem um metro a um metro da câmera. */
export function measureInMeters(
  points: Points,
  material: ShaderMaterial,
  camera: PerspectiveCamera,
): void {
  const pixelsPerMeter = { value: 1 };
  material.uniforms.pixelsPerMeter = pixelsPerMeter;
  points.onBeforeRender = (renderer) => {
    const height = renderer.getRenderTarget()?.height ?? renderer.domElement.height;
    pixelsPerMeter.value = (height / 2) * camera.projectionMatrix.elements[5];
    material.uniformsNeedUpdate = true;
  };
}
