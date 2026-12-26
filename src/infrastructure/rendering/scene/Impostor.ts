import {
  type BufferGeometry,
  Color,
  LinearMipmapLinearFilter,
  Matrix3,
  Mesh,
  MeshStandardMaterial,
  NoColorSpace,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { replaceOnce } from '../materials/replaceOnce';
import { type BakedPart } from './bakeMeshes';

/** Uma foto a cada 45 graus em volta da planta. */
const VIEWS = 8;
const VIEW_PIXELS = 256;
/** Bordas mais ralas que isto somem. */
const CUTOFF = 0.35;

const PHOTO_VERTEX = /* glsl */ `
  uniform mat3 mapTransform;
  varying vec2 vPhotoUv;
  varying vec3 vPhotoNormal;
  varying float vPhotoUp;
  void main() {
    vPhotoUv = (mapTransform * vec3(uv, 1.0)).xy;
    vPhotoNormal = normalMatrix * normal;
    vPhotoUp = normal.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PHOTO_FRAGMENT = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 tint;
  uniform float cutoff;
  uniform float snow;
  uniform bool takesRelief;
  varying vec2 vPhotoUv;
  varying vec3 vPhotoNormal;
  varying float vPhotoUp;
  void main() {
    vec4 color = texture2D(map, vPhotoUv);
    if (color.a < cutoff) discard;
    vec3 normal = normalize(vPhotoNormal);
    // Folha vista por trás: a luz dela é a do lado que se vê.
    if (!gl_FrontFacing) normal = -normal;
    float cover = smoothstep(0.42, 0.68, vPhotoUp) * snow;
    vec3 seen = mix(color.rgb * tint, vec3(0.66, 0.71, 0.78), cover);
    gl_FragColor = vec4(takesRelief ? normal * 0.5 + 0.5 : seen, 1.0);
  }
`;

// O cartão gira para a câmera e mostra a foto do ângulo mais próximo.
const CARD = /* glsl */ `
  vec3 axisX = normalize(instanceMatrix[0].xyz);
  vec3 axisZ = normalize(instanceMatrix[2].xyz);
  vec3 toCamera = cameraPosition - instanceMatrix[3].xyz;
  vec2 seenFrom = normalize(vec2(dot(axisX, toCamera), dot(axisZ, toCamera)));
  float turn = atan(seenFrom.x, seenFrom.y) / 6.2831853 * float(VIEWS);
  float view = mod(floor(turn + 0.5), float(VIEWS));
  vec3 objectNormal = vec3(seenFrom.x, 0.0, seenFrom.y);
  vMapUv.x = (vMapUv.x + view) / float(VIEWS);
  vNormalMapUv.x = vMapUv.x;
`;

const CARD_POSITION = /* glsl */ `
  vec3 transformed = vec3(seenFrom.y * position.x, position.y, -seenFrom.x * position.x);
`;

export interface Impostor {
  readonly geometry: BufferGeometry;
  readonly material: MeshStandardMaterial;
  dispose(): void;
}

/**
 * Fotografa a planta de vários lados e devolve um cartão de 2 triângulos que a substitui de longe.
 * São duas fotos por lado: a cor, sem luz, e o relevo, para o sol da fase iluminar o cartão.
 */
export function createImpostor(
  renderer: WebGLRenderer,
  parts: readonly BakedPart[],
  snow = 0,
): Impostor {
  const { reach, bottom, top } = sizeOf(parts);
  const camera = new OrthographicCamera(-reach, reach, top, bottom, 0.01, reach * 4);
  const scene = new Scene();
  const takesRelief = { value: false };
  const photos = parts.map(({ geometry, material }) => {
    const photo = createPhotoMaterial(material, takesRelief, snow);
    scene.add(new Mesh(geometry, photo));
    return photo;
  });

  const shoot = (relief: boolean): WebGLRenderTarget => {
    takesRelief.value = relief;
    const target = new WebGLRenderTarget(VIEWS * VIEW_PIXELS, VIEW_PIXELS, {
      colorSpace: relief ? NoColorSpace : SRGBColorSpace,
      generateMipmaps: true,
      minFilter: LinearMipmapLinearFilter,
    });
    renderer.setRenderTarget(target);
    renderer.clear();
    for (let view = 0; view < VIEWS; view++) {
      const angle = (view / VIEWS) * Math.PI * 2;
      camera.position.set(Math.sin(angle) * reach * 2, 0, Math.cos(angle) * reach * 2);
      camera.lookAt(0, 0, 0);
      target.viewport.set(view * VIEW_PIXELS, 0, VIEW_PIXELS, VIEW_PIXELS);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    }
    return target;
  };

  const before = {
    target: renderer.getRenderTarget(),
    color: renderer.getClearColor(new Color()),
    alpha: renderer.getClearAlpha(),
    autoClear: renderer.autoClear,
  };
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  const color = shoot(false);
  const relief = shoot(true);
  renderer.autoClear = before.autoClear;
  renderer.setClearColor(before.color, before.alpha);
  renderer.setRenderTarget(before.target);
  for (const photo of photos) photo.dispose();

  const geometry = new PlaneGeometry(reach * 2, top - bottom).translate(0, (top + bottom) / 2, 0);
  const material = createCardMaterial(color.texture, relief.texture);
  return {
    geometry,
    material,
    dispose: () => {
      geometry.dispose();
      material.dispose();
      color.dispose();
      relief.dispose();
    },
  };
}

function sizeOf(parts: readonly BakedPart[]) {
  let [reach, bottom, top] = [0, Infinity, -Infinity];
  for (const { geometry } of parts) {
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      reach = Math.max(reach, Math.hypot(position.getX(i), position.getZ(i)));
      bottom = Math.min(bottom, position.getY(i));
      top = Math.max(top, position.getY(i));
    }
  }
  // Uma folga, para a foto vizinha não vazar pela borda quando a imagem encolhe.
  return { reach: reach * 1.04, bottom, top };
}

function createPhotoMaterial(
  material: BakedPart['material'],
  takesRelief: { value: boolean },
  snow: number,
): ShaderMaterial {
  if (!(material instanceof MeshStandardMaterial) || !material.map) {
    throw new TypeError(`${material.name}: a foto precisa de um material com imagem de cor`);
  }
  const { map, color, transparent, alphaTest } = material;
  map.updateMatrix();
  return new ShaderMaterial({
    vertexShader: PHOTO_VERTEX,
    fragmentShader: PHOTO_FRAGMENT,
    side: 2,
    uniforms: {
      map: { value: map },
      mapTransform: { value: new Matrix3().copy(map.matrix) },
      tint: { value: color },
      cutoff: { value: transparent || alphaTest > 0 ? 0.5 : 0 },
      snow: { value: snow },
      takesRelief,
    },
  });
}

function createCardMaterial(color: Texture, relief: Texture): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    map: color,
    normalMap: relief,
    roughness: 0.9,
    metalness: 0,
    alphaTest: CUTOFF,
  });
  material.defines = { ...material.defines, VIEWS };
  material.onBeforeCompile = (shader) => {
    const vertex: readonly (readonly [string, string])[] = [
      ['#include <beginnormal_vertex>', CARD],
      ['#include <begin_vertex>', CARD_POSITION],
    ];
    for (const [search, replacement] of vertex) {
      shader.vertexShader = replaceOnce(shader.vertexShader, search, replacement);
    }
    // Ao encolher, a foto se mistura com o fundo vazio. Dividir pela opacidade tira o fundo da
    // conta; sem isto, toda árvore distante teria um contorno preto.
    shader.fragmentShader = replaceOnce(
      shader.fragmentShader,
      '#include <map_fragment>',
      `vec4 photo = texture2D(map, vMapUv);
       diffuseColor.rgb *= photo.rgb / max(photo.a, 0.01);
       diffuseColor.a *= photo.a;`,
    );
    shader.fragmentShader = replaceOnce(
      shader.fragmentShader,
      '#include <normal_fragment_maps>',
      `vec4 bump = texture2D(normalMap, vNormalMapUv);
       normal = normalize(tbn * (bump.xyz / max(bump.a, 0.01) * 2.0 - 1.0));`,
    );
  };
  material.customProgramCacheKey = () => 'impostor';
  return material;
}
