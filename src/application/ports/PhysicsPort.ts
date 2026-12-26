import { type EntityId } from '@domain/shared/ids';
import { type Vec3 } from '@domain/shared/Vec3';

export interface CharacterMovement {
  /** Os pés do personagem, depois de considerar paredes, degraus e chão. */
  readonly position: Vec3;
  /** Pisa em algo que não é íngreme demais. */
  readonly grounded: boolean;
  /** Direções (tamanho 1) que saem das paredes que barraram o movimento. */
  readonly walls: readonly Vec3[];
  readonly hitCeiling: boolean;
  /** Quanto a plataforma móvel sob os pés o carregou neste passo. */
  readonly carried: Vec3;
  /** Altura do degrau subido (positiva) ou descido (negativa) de uma vez neste passo. */
  readonly stepped: number;
}

/**
 * Ordem de cada passo: `movePlatform` para cada plataforma, `step` e, por último,
 * `moveCharacter`. Assim o personagem já encontra o mundo no lugar certo.
 */
export interface PhysicsPort {
  step(deltaSeconds: number): void;
  /** Leva a plataforma até a posição no próximo `step`. Quem estiver em cima vai junto. */
  movePlatform(id: EntityId, position: Vec3): void;
  /** Uma plataforma que desabou deixa de barrar até voltar. */
  setPlatformSolid(id: EntityId, isSolid: boolean): void;
  /** Tenta deslocar; a posição devolvida já considera paredes, degraus e chão. */
  moveCharacter(id: EntityId, displacement: Vec3): CharacterMovement;
  /** Coloca direto na posição, sem colidir no caminho. Usado ao renascer. */
  placeCharacter(id: EntityId, position: Vec3): void;
  /** Tira do cenário um obstáculo que quebrou. */
  removeSolid(id: EntityId): void;
  /** Itens e perigos que o personagem está tocando. */
  sensorsTouching(id: EntityId): readonly EntityId[];
  /** Quanto uma esfera anda de `from` até `to` antes de bater no cenário: 1 é o caminho todo. */
  castSphere(from: Vec3, to: Vec3, radius: number): number;
}
