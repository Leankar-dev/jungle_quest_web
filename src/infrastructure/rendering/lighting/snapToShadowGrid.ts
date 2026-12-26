import { Quaternion, Vector3 } from 'three';

/** Reaproveitado a cada quadro, para não gerar lixo de memória. */
const inverse = new Quaternion();

/**
 * Arredonda o alvo da sombra à grade do mapa de sombras. Sem isso, a cada passo do jogador os
 * pontos da sombra cairiam em outro lugar, e as bordas tremeriam.
 */
export function snapToShadowGrid(
  target: Vector3,
  lightRotation: Quaternion,
  texelMeters: number,
  result = new Vector3(),
): Vector3 {
  result.copy(target).applyQuaternion(inverse.copy(lightRotation).invert());
  result.x = Math.round(result.x / texelMeters) * texelMeters;
  result.y = Math.round(result.y / texelMeters) * texelMeters;
  result.z = Math.round(result.z / texelMeters) * texelMeters;
  return result.applyQuaternion(lightRotation);
}
