import RAPIER from '@dimforge/rapier3d-compat';
import { type CharacterMovement, type PhysicsPort } from '@application/ports/PhysicsPort';
import { type EntityId } from '@domain/shared/ids';
import { vec3, type Vec3 } from '@domain/shared/Vec3';

/** Caixa do cenário. A posição é o centro. */
export interface SolidBox {
  readonly size: Vec3;
  readonly position: Vec3;
  /** Inclinação em torno do eixo X, em radianos. */
  readonly tilt?: number;
}

export type SensorKind = 'item' | 'hazard';

export interface SensorSphere {
  readonly kind: SensorKind;
  readonly position: Vec3;
  readonly radius: number;
}

export const CHARACTER_HEIGHT = 1.81;
const CHARACTER_RADIUS = 0.3;
const MAX_STEP_HEIGHT = 0.35;
const MAX_SLOPE = Math.PI / 4;
/** Desce de uma vez os mesmos degraus que sobe. */
const SNAP_TO_GROUND = MAX_STEP_HEIGHT;
/** Folga entre a cápsula e o cenário, para as contas não começarem com os dois encostados. */
const SKIN = 0.02;
/** Até que distância abaixo dos pés ainda é chão. */
const GROUND_REACH = 0.06;

const HALF_SEGMENT = CHARACTER_HEIGHT / 2 - CHARACTER_RADIUS;
/** Dos pés ao centro da cápsula. */
const CENTER_HEIGHT = CHARACTER_HEIGHT / 2 + SKIN;
const MIN_GROUND_NORMAL_Y = Math.cos(MAX_SLOPE) - 1e-3;
/** Do centro até um ponto logo além da quina em que a cápsula encostou. */
const LEDGE_PROBE = CHARACTER_RADIUS + SKIN + 0.05;
/** Desníveis menores que isto não dão tranco visível. */
const MIN_VISIBLE_STEP = 0.05;
const ROUNDING = 1e-4;
/** Meio segundo: raspar numa quina por um instante não pode valer como chão. */
const STUCK_STEPS = 30;
const LEDGE_REACH = 0.1;
/** Uns 25°: um pé quase todo sobre a quina ainda pousa. */
const MIN_LANDING_NORMAL_Y = 0.9;
/** Entre o fundo redondo da cápsula e uma rampa de 45°, bem no centro, sobra este vão. */
const RAMP_GAP = CHARACTER_RADIUS * (Math.SQRT2 - 1) + SKIN + GROUND_REACH;
const NO_ROTATION = { x: 0, y: 0, z: 0, w: 1 };
const DOWN = { x: 0, y: -1, z: 0 };

/** Cada grupo é um bit. Dois objetos colidem se cada um aceita o grupo do outro. */
const GROUP = { player: 1, solid: 2, item: 4, hazard: 8 } as const;
/** O Rapier guarda em um número: o que sou (16 bits altos) e com quem colido (16 baixos). */
const groups = (membership: number, accepts: number): number => (membership << 16) | accepts;
const PLAYER_VS_SOLID = groups(GROUP.player, GROUP.solid);
const PLAYER_VS_SENSORS = groups(GROUP.player, GROUP.item | GROUP.hazard);

/**
 * Colisor solto, sem corpo: com um corpo cinemático, o controlador do Rapier aplica por conta
 * própria o atrito da plataforma, e o personagem não conseguia andar em cima dela.
 */
interface Platform {
  readonly collider: RAPIER.Collider;
  /** Do centro da caixa até a posição usada em `movePlatform`. */
  readonly centerY: number;
  position: Vec3;
  next: Vec3;
  /** Quanto andou no último passo. */
  delta: Vec3;
}

interface Character {
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  grounded: boolean;
  platform: Platform | null;
  /** Para que lado está o degrau recém-subido, enquanto o corpo não passa da quina. */
  ledge: Vec3 | null;
  /** Passos seguidos tentando cair sem sair do lugar. */
  blockedSteps: number;
}

interface Slide {
  readonly moved: Vec3;
  /** Tudo em que encostou e que não serve para pousar. */
  readonly steep: readonly Vec3[];
  /** Só o que de fato barrou o caminho. */
  readonly walls: readonly Vec3[];
  readonly hitCeiling: boolean;
}

/** Único arquivo que conhece o Rapier: trocar a biblioteca de física mexe só aqui. */
export class RapierPhysics implements PhysicsPort {
  // A gravidade é do PlayerMotor; aqui não há corpos soltos.
  private readonly world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  private readonly controller = this.world.createCharacterController(SKIN);
  private readonly characters = new Map<EntityId, Character>();
  private readonly platforms = new Map<EntityId, Platform>();
  private readonly platformByCollider = new Map<number, Platform>();
  /** Obstáculos que podem quebrar. */
  private readonly breakables = new Map<EntityId, RAPIER.Collider>();
  private readonly sensorByCollider = new Map<number, EntityId>();
  private readonly footShape = new RAPIER.Ball(CHARACTER_RADIUS);
  private readonly bodyShape = new RAPIER.Capsule(HALF_SEGMENT, CHARACTER_RADIUS);

  private constructor() {
    this.controller.setMaxSlopeClimbAngle(MAX_SLOPE);
    this.controller.setMinSlopeSlideAngle(MAX_SLOPE);
  }

  /** Espera o WebAssembly do Rapier ficar pronto. */
  static async create(): Promise<RapierPhysics> {
    await RAPIER.init();
    return new RapierPhysics();
  }

  addSolid(box: SolidBox): void {
    const half = (box.tilt ?? 0) / 2;
    this.world.createCollider(
      boxShape(box.size)
        .setTranslation(box.position.x, box.position.y, box.position.z)
        .setRotation({ x: Math.sin(half), y: 0, z: 0, w: Math.cos(half) }),
    );
  }

  /**
   * Cilindro em pé, apoiado em `base`: troncos, pedras e pilares. Só o que pode quebrar precisa
   * de `id`.
   */
  addCylinder({ x, y, z }: Vec3, radius: number, height: number, id?: EntityId): void {
    const collider = this.world.createCollider(
      solid(RAPIER.ColliderDesc.cylinder(height / 2, radius)).setTranslation(x, y + height / 2, z),
    );
    if (id) this.breakables.set(id, collider);
  }

  /** `centerY`: onde fica o centro da caixa em relação à posição usada em `movePlatform`. */
  addPlatform(id: EntityId, size: Vec3, position: Vec3, centerY = 0): void {
    const { x, y, z } = position;
    const collider = this.world.createCollider(boxShape(size).setTranslation(x, y + centerY, z));
    const platform: Platform = {
      collider,
      centerY,
      position,
      next: position,
      delta: vec3(0, 0, 0),
    };
    this.platforms.set(id, platform);
    this.platformByCollider.set(collider.handle, platform);
  }

  addSensor(id: EntityId, { kind, position, radius }: SensorSphere): void {
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.ball(radius)
        .setTranslation(position.x, position.y, position.z)
        .setSensor(true)
        .setCollisionGroups(groups(GROUP[kind], GROUP.player)),
    );
    this.sensorByCollider.set(collider.handle, id);
  }

  addCharacter(id: EntityId, feet: Vec3): void {
    const body = this.world.createRigidBody(kinematicAt(centerOf(feet)));
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.capsule(HALF_SEGMENT, CHARACTER_RADIUS).setCollisionGroups(
        groups(GROUP.player, GROUP.solid | GROUP.item | GROUP.hazard),
      ),
      body,
    );
    this.characters.set(id, {
      body,
      collider,
      grounded: false,
      platform: null,
      ledge: null,
      blockedSteps: 0,
    });
  }

  step(deltaSeconds: number): void {
    for (const platform of this.platforms.values()) {
      const { collider, centerY, position: from, next: to } = platform;
      collider.setTranslation({ x: to.x, y: to.y + centerY, z: to.z });
      platform.delta = vec3(to.x - from.x, to.y - from.y, to.z - from.z);
      platform.position = to;
    }
    this.world.timestep = deltaSeconds;
    this.world.step();
  }

  movePlatform(id: EntityId, position: Vec3): void {
    known(this.platforms, id).next = position;
  }

  setPlatformSolid(id: EntityId, isSolid: boolean): void {
    const platform = known(this.platforms, id);
    platform.collider.setEnabled(isSolid);
    if (isSolid) return;
    for (const character of this.characters.values()) {
      if (character.platform === platform) character.platform = null;
    }
  }

  moveCharacter(id: EntityId, displacement: Vec3): CharacterMovement {
    const character = known(this.characters, id);
    const carried = this.carry(character);
    this.pushOutOfPlatforms(character);

    const start = character.body.translation();
    const walking = character.grounded && displacement.y <= 0;
    // No ar, o ajuste ao chão cancelaria o pulo.
    if (walking) this.controller.enableSnapToGround(SNAP_TO_GROUND);
    else this.controller.disableSnapToGround();

    let slide = this.slide(character, displacement);
    const climbed = walking ? this.stepUp(character, slide.walls) : 0;
    if (climbed > 0) slide = this.slide(character, displacement);
    else if (!walking && slide.moved.y > Math.max(0, displacement.y) + ROUNDING) {
      // O fundo redondo da cápsula escorregaria por cima da quina, somando altura ao pulo.
      slide = this.slide(character, withoutPush(displacement, slide.steep));
    }
    this.shift(character, slide.moved);
    this.findGround(character, walking);
    if (walking && !character.grounded) this.settleOnStep(character);

    const end = character.body.translation();
    const { x, y, z } = slide.moved;
    // Desceu mais do que a rampa mais íngreme permitiria: foi um degrau.
    const fell = end.y - start.y - climbed;
    const dropped = walking && fell < -Math.hypot(x, z) - MIN_VISIBLE_STEP ? fell : 0;
    const blocked = displacement.y < 0 && Math.hypot(x, y, z) < ROUNDING;
    character.blockedSteps = blocked ? character.blockedSteps + 1 : 0;
    return {
      position: feetOf(end),
      // Preso entre dois planos íngremes: sem isto, nunca mais conseguiria pular.
      grounded: character.grounded || character.blockedSteps >= STUCK_STEPS,
      walls: slide.walls,
      hitCeiling: displacement.y > 0 && slide.hitCeiling && end.y - start.y < displacement.y,
      carried,
      stepped: climbed + dropped,
    };
  }

  placeCharacter(id: EntityId, feet: Vec3): void {
    const character = known(this.characters, id);
    character.body.setTranslation(centerOf(feet), true);
    character.grounded = false;
    character.platform = null;
    character.ledge = null;
    this.world.propagateModifiedBodyPositionsToColliders();
  }

  removeSolid(id: EntityId): void {
    this.world.removeCollider(known(this.breakables, id), true);
    this.breakables.delete(id);
  }

  /** Pares de pontos (x, y, z) com o contorno de todos os colisores. Só para depuração. */
  debugLines(): Float32Array {
    return this.world.debugRender().vertices;
  }

  sensorsTouching(id: EntityId): readonly EntityId[] {
    const touching: EntityId[] = [];
    this.world.intersectionsWithShape(
      known(this.characters, id).body.translation(),
      NO_ROTATION,
      this.bodyShape,
      (collider) => {
        const sensor = this.sensorByCollider.get(collider.handle);
        if (sensor) touching.push(sensor);
        return true;
      },
      undefined,
      PLAYER_VS_SENSORS,
    );
    return touching;
  }

  castSphere(from: Vec3, to: Vec3, radius: number): number {
    const path = vec3(to.x - from.x, to.y - from.y, to.z - from.z);
    // Com a velocidade igual ao caminho, o tempo até bater já é a fração percorrida.
    const hit = this.world.castShape(
      from,
      NO_ROTATION,
      path,
      new RAPIER.Ball(radius),
      0,
      1,
      true,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      PLAYER_VS_SOLID,
    );
    return hit?.time_of_impact ?? 1;
  }

  /** O Rapier vive fora do JavaScript: o coletor de lixo não libera a memória dele. */
  dispose(): void {
    this.world.free();
  }

  private shift({ body }: Character, by: Vec3): void {
    const { x, y, z } = body.translation();
    body.setTranslation({ x: x + by.x, y: y + by.y, z: z + by.z }, true);
    this.world.propagateModifiedBodyPositionsToColliders();
  }

  /** A plataforma já andou no `step`; aqui o passageiro a acompanha, sem atravessar paredes. */
  private carry(character: Character): Vec3 {
    const delta = character.platform?.delta;
    if (!delta) return vec3(0, 0, 0);
    // Primeiro a altura: se ela subiu, os pés começariam dentro dela.
    this.shift(character, vec3(0, delta.y, 0));
    const reach = this.castBody(character, vec3(delta.x, 0, delta.z));
    this.shift(character, vec3(delta.x * reach, 0, delta.z * reach));
    return vec3(delta.x * reach, delta.y, delta.z * reach);
  }

  /** Calcula, sem aplicar, o deslocamento que desliza ao longo dos obstáculos. */
  private slide(character: Character, desired: Vec3): Slide {
    this.controller.computeColliderMovement(
      character.collider,
      desired,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      PLAYER_VS_SOLID,
    );
    const { x, y, z } = this.controller.computedMovement();
    const moved = vec3(x, y, z);
    return { moved, ...this.readCollisions(desired, moved) };
  }

  /**
   * Sobe um degrau e devolve a altura. O degrau automático do Rapier travava conforme a
   * velocidade; esta regra é direta: logo atrás do obstáculo há chão plano, baixo o bastante?
   */
  private stepUp(character: Character, walls: readonly Vec3[]): number {
    for (const wall of walls) {
      const length = Math.hypot(wall.x, wall.z);
      const inward = vec3(-wall.x / length, 0, -wall.z / length);
      const height = this.groundAhead(character, inward, MAX_STEP_HEIGHT);
      if (height === null || height < ROUNDING) continue;
      if (this.castBody(character, vec3(0, height, 0)) < 1) continue;
      this.shift(character, vec3(0, height, 0));
      character.ledge = inward;
      return height;
    }
    return 0;
  }

  /** Altura do chão pisável logo à frente, em relação aos pés. Nulo se não houver. */
  private groundAhead(
    character: Character,
    direction: Vec3,
    above: number,
    below = GROUND_REACH,
  ): number | null {
    const { x, y, z } = character.body.translation();
    const start = above + ROUNDING;
    const ray = new RAPIER.Ray(
      {
        x: x + direction.x * LEDGE_PROBE,
        y: y - CENTER_HEIGHT + start,
        z: z + direction.z * LEDGE_PROBE,
      },
      DOWN,
    );
    const hit = this.world.castRayAndGetNormal(
      ray,
      start + below,
      true,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      PLAYER_VS_SOLID,
    );
    // Distância zero: o raio nasceu dentro de uma parede mais alta que o degrau.
    if (!hit || hit.timeOfImpact === 0 || hit.normal.y < MIN_GROUND_NORMAL_Y) return null;
    return start - hit.timeOfImpact;
  }

  /** Fração de `path` que o corpo percorre antes de bater. */
  private castBody(character: Character, path: Vec3): number {
    if (path.x === 0 && path.y === 0 && path.z === 0) return 1;
    const hit = this.world.castShape(
      character.body.translation(),
      NO_ROTATION,
      path,
      this.bodyShape,
      0,
      1,
      // Encostado e se afastando não é batida: é o caso dos pés sobre a plataforma.
      false,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      PLAYER_VS_SOLID,
    );
    return hit?.time_of_impact ?? 1;
  }

  /** Uma plataforma que avança de lado empurra o jogador em vez de atravessá-lo. */
  private pushOutOfPlatforms(character: Character): void {
    for (const platform of this.platforms.values()) {
      if (platform === character.platform || !platform.collider.isEnabled()) continue;
      const contact = character.collider.contactCollider(platform.collider, 0);
      if (!contact || contact.distance >= 0) continue;
      const depth = contact.distance;
      const { x, y, z } = contact.normal1;
      this.shift(character, vec3(x * depth, y * depth, z * depth));
    }
  }

  private readCollisions(desired: Vec3, moved: Vec3): Omit<Slide, 'moved'> {
    const steep: Vec3[] = [];
    const walls: Vec3[] = [];
    let hitCeiling = false;
    for (let i = 0; i < this.controller.numComputedCollisions(); i++) {
      const normal = this.controller.computedCollision(i)?.normal1;
      if (!normal) continue;
      if (normal.y < -MIN_GROUND_NORMAL_Y) hitCeiling = true;
      const direction = vec3(normal.x, normal.y, normal.z);
      if (Math.abs(normal.y) < MIN_LANDING_NORMAL_Y) steep.push(direction);
      if (Math.abs(normal.y) >= MIN_GROUND_NORMAL_Y) continue;
      const wanted = desired.x * normal.x + desired.z * normal.z;
      const got = moved.x * normal.x + moved.z * normal.z;
      if (wanted < 0 && got > wanted / 2) walls.push(direction);
    }
    return { steep, walls, hitCeiling };
  }

  /**
   * Descendo uma escada depressa, a cápsula passa raspando na quina, íngreme demais para contar
   * como chão. Se há um degrau baixo sob o centro do corpo, assenta nele em vez de cair.
   */
  private settleOnStep(character: Character): void {
    if (this.groundAhead(character, vec3(0, 0, 0), 0, MAX_STEP_HEIGHT + SKIN) === null) return;
    const reach = this.castBody(character, vec3(0, -SNAP_TO_GROUND, 0)) * SNAP_TO_GROUND;
    this.shift(character, vec3(0, -Math.max(0, reach - SKIN), 0));
    character.grounded = true;
  }

  /** Desce uma esfera a partir dos pés: diz se há chão, se é íngreme e se é uma plataforma. */
  private findGround(character: Character, walking: boolean): void {
    const { x, y, z } = character.body.translation();
    const hit = this.world.castShape(
      { x, y: y - HALF_SEGMENT, z },
      NO_ROTATION,
      DOWN,
      this.footShape,
      0,
      SKIN + GROUND_REACH,
      true,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      PLAYER_VS_SOLID,
    );
    const slope = hit?.normal1.y ?? 0;
    // A esfera encosta de lado em uma quina e "vê" uma rampa que não existe. Para pousar, o centro
    // do corpo precisa ter chão: sem isto, dava para se pendurar em blocos altos demais.
    const landed =
      walking ||
      slope >= MIN_LANDING_NORMAL_Y ||
      this.groundAhead(character, vec3(0, 0, 0), 0, RAMP_GAP) !== null;
    character.grounded = slope >= MIN_GROUND_NORMAL_Y && landed;
    character.platform =
      hit && character.grounded ? (this.platformByCollider.get(hit.collider.handle) ?? null) : null;

    // O alcance da busca é maior que a folga normal: encosta de vez, sem pairar 2 cm acima.
    if (hit && character.grounded && !walking) {
      this.shift(character, vec3(0, SKIN - hit.time_of_impact, 0));
    }

    // Acabou de subir um degrau: o centro ainda está antes da quina, mas a ponta do pé já pisa.
    const onLedge =
      !character.grounded &&
      character.ledge !== null &&
      this.groundAhead(character, character.ledge, LEDGE_REACH) !== null;
    if (onLedge) character.grounded = true;
    else character.ledge = null;
  }
}

const solid = (shape: RAPIER.ColliderDesc): RAPIER.ColliderDesc =>
  shape.setCollisionGroups(groups(GROUP.solid, GROUP.player));

const boxShape = ({ x, y, z }: Vec3): RAPIER.ColliderDesc =>
  solid(RAPIER.ColliderDesc.cuboid(x / 2, y / 2, z / 2));

/** Cinemático: o código decide para onde vai; nada o empurra nem o derruba. */
const kinematicAt = ({ x, y, z }: Vec3): RAPIER.RigidBodyDesc =>
  RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z);

/** Tira do deslocamento a parte que empurra as paredes; sobra a que corre ao longo delas. */
function withoutPush(displacement: Vec3, walls: readonly Vec3[]): Vec3 {
  let { x, z } = displacement;
  for (const wall of walls) {
    const length = Math.hypot(wall.x, wall.z);
    const into = (x * wall.x + z * wall.z) / length;
    if (into >= 0) continue;
    x -= (wall.x / length) * into;
    z -= (wall.z / length) * into;
  }
  return vec3(x, displacement.y, z);
}

const centerOf = ({ x, y, z }: Vec3): Vec3 => vec3(x, y + CENTER_HEIGHT, z);
const feetOf = ({ x, y, z }: Vec3): Vec3 => vec3(x, y - CENTER_HEIGHT, z);

function known<T>(items: ReadonlyMap<EntityId, T>, id: EntityId): T {
  const item = items.get(id);
  if (!item) throw new Error(`${id} não foi adicionado à física`);
  return item;
}
