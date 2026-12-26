import { DoubleSide, type IUniform, ShaderMaterial, type Texture, Vector3 } from 'three';
import { type Rgb } from '../themes/WorldTheme';

export interface PortalOptions {
  readonly noise: Texture;
  readonly color: Rgb;
  readonly time: IUniform<number>;
  /** 0 fechado, 1 aberto: a energia cresce do meio para a borda. */
  readonly opened: IUniform<number>;
}

const VERTEX = /* glsl */ `
  varying vec2 vPlace;
  void main() {
    // A malha não tem UV: a posição, de -1 a 1, faz o mesmo papel.
    vPlace = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Em coordenadas polares, "girar" é somar ao ângulo e "sugar" é somar à distância. Somar a distância
// ao ângulo torce as faixas em espiral.
const FRAGMENT = /* glsl */ `
  uniform sampler2D noiseMap;
  uniform vec3 color;
  uniform float time;
  uniform float opened;
  varying vec2 vPlace;
  void main() {
    vec2 place = vPlace / vec2(0.64, 1.0);
    float distance = length(place);
    float turn = atan(place.y, place.x) / 6.2831853;
    // textureLod: na emenda do círculo o ângulo salta, e a placa escolheria a versão borrada.
    float slow = textureLod(noiseMap, vec2(turn * 2.0 + distance * 0.9 - time * 0.09, distance * 0.55 + time * 0.16), 1.0).r;
    float fast = textureLod(noiseMap, vec2(turn * 3.0 - distance * 1.4 - time * 0.17, distance * 0.8 + time * 0.3), 1.0).r;
    float arms = 0.5 + 0.5 * sin(turn * 18.849556 + distance * 7.0 - time * 1.9 + slow * 5.0);
    float energy = smoothstep(0.25, 0.95, slow * 0.55 + fast * 0.45 + arms * 0.32);
    float core = exp(-distance * distance * 7.0);
    float rim = smoothstep(0.62, 0.95, distance);
    float grown = 1.0 - smoothstep(opened * 1.35 - 0.3, opened * 1.35, distance);
    // O fundo escuro dá contraste às faixas; só o miolo chega perto do branco.
    // Ao quadrado: a cor mais forte manda, e a energia não desbota perto do branco.
    vec3 pure = color * color / max(color.r, max(color.g, color.b));
    vec3 light = pure * (0.03 + energy * energy * 0.34 + rim * 0.09 + core * 0.3) + vec3(core * 0.16);
    gl_FragColor = vec4(light, (0.95 + energy * 0.05) * grown);
  }
`;

/** Energia em espiral. Sem névoa: aparece de longe, porque é o marco que diz para onde ir. */
export function createPortalMaterial({
  noise,
  color,
  time,
  opened,
}: PortalOptions): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      noiseMap: { value: noise },
      color: { value: new Vector3(...color) },
      time,
      opened,
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
  });
}
