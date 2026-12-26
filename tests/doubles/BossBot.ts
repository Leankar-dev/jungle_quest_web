import { NO_INTENT, type PlayerIntent } from '@application/ports/InputPort';
import { type RandomSource } from '@application/ports/RandomSource';
import { type BossFight } from '@application/systems/boss/BossFight';
import { ATTACK_SECONDS, SHOCK_WAVE, STONE } from '@application/systems/boss/bossConfig';
import { type LevelPlay } from '@application/systems/LevelPlay';
import { type Vec3, vec3 } from '@domain/shared/Vec3';

const STEP = 1 / 60;
/** Do botão até os pés passarem da altura da onda, com folga. */
const JUMP_LEAD = 0.16;
/** Encostado o bastante para o machado alcançar o núcleo. */
const AXE_REACH = 2;
const CRAWLER_REACH = 2.4;
/** Segundos antes de a pedra cair em que quem acerta aperta o ataque. */
const RETURN_LEAD = 0.36;
/** Quem erra hesita este tempo antes de aproveitar uma abertura. */
const HESITATION = 1;

type Decision = 'jump' | 'dodge' | 'return' | 'lure' | 'punish';

/**
 * Luta como uma pessoa: vê o aviso e decide. `skill` é a chance de cada decisão sair certa; a errada
 * é a de quem não reagiu. Só usa a mesma entrada que o jogador tem.
 */
export class BossBot {
  seconds = 0;
  /** Atordoa, mas não aproveita. */
  pacifist = false;
  private readonly choices = new Map<string, boolean>();
  private readonly fight: BossFight;
  private turn = 0;
  private lastPhase = '';

  constructor(
    private readonly play: LevelPlay,
    private readonly skill: number,
    private readonly random: RandomSource,
  ) {
    if (!play.boss) throw new Error('Esta fase não tem chefe');
    this.fight = play.boss;
  }

  /** Joga até acabar ou até o limite, em segundos de jogo. */
  run(isOver: () => boolean, limit: number): void {
    while (!isOver() && this.seconds < limit) this.update();
  }

  update(): void {
    const { phase } = this.fight.brain;
    if (phase !== this.lastPhase) {
      this.lastPhase = phase;
      this.turn++;
    }
    this.seconds += STEP;
    this.play.update(STEP, this.decide());
  }

  /** Uma resposta por situação: quem não viu o aviso não muda de ideia no passo seguinte. */
  private gets(decision: Decision): boolean {
    const key = `${decision}${String(this.turn)}`;
    const known = this.choices.get(key);
    if (known !== undefined) return known;
    const isRight = this.random.next() < this.skill;
    this.choices.set(key, isRight);
    return isRight;
  }

  private decide(): PlayerIntent {
    const { brain, isArriving } = this.fight;
    if (isArriving) return { ...NO_INTENT, jump: this.seconds > 0.5 };
    const jump = this.mustJump() && this.gets('jump');
    const stone = this.nearestStone();
    if (stone) {
      const move = this.answerStone(stone);
      if (move) return { ...move, jump: jump || move.jump };
    }
    const crawler = this.nearestCrawler();
    if (crawler) return { ...this.walkTo(crawler, 0), attack: true, jump };
    if (brain.phase === 'stunned' && !this.pacifist) return { ...this.punish(), jump };
    if (brain.phase === 'warning' && brain.attack === 'charge') return this.sidestep();
    if (brain.phase === 'attacking' && brain.attack === 'charge') return this.sidestep();
    return { ...this.position(), jump };
  }

  private mustJump(): boolean {
    const { brain, wave, mover } = this.fight;
    const { x, z } = this.feet;
    const radius = wave.radiusAt(1);
    if (radius !== null) {
      const left = Math.hypot(x - wave.center.x, z - wave.center.z) - radius;
      // Segura o botão no ar: um toque curto pularia baixo.
      return left > -SHOCK_WAVE.halfThickness * 2 && left / SHOCK_WAVE.speed < JUMP_LEAD;
    }
    if (brain.phase !== 'warning' || brain.attack !== 'slam') return false;
    const fists = mover.ahead(SHOCK_WAVE.fistReach);
    const far = Math.max(0, Math.hypot(x - fists.x, z - fists.z) - SHOCK_WAVE.halfThickness);
    const left = ATTACK_SECONDS.slam.warning - brain.secondsInPhase;
    return left + far / SHOCK_WAVE.speed < JUMP_LEAD;
  }

  private nearestStone() {
    const { x, z } = this.feet;
    return this.fight.stones.items.find(
      ({ state, target }) =>
        state === 'flying' && Math.hypot(target.x - x, target.z - z) < STONE.splashRadius + 0.6,
    );
  }

  private answerStone({
    target,
    secondsLeft,
  }: {
    readonly target: Vec3;
    readonly secondsLeft: number;
  }): PlayerIntent | null {
    const { position } = this.fight.mover;
    if (this.fight.returnsStones) {
      const isRight = this.gets('return');
      const facing = this.walkTo(position, 0);
      // Um passo curto só para ficar de frente; depois, espera a hora.
      const move = secondsLeft > 0.95 ? facing.move : NO_INTENT.move;
      return { ...NO_INTENT, move, attack: isRight && secondsLeft < RETURN_LEAD };
    }
    if (!this.gets('dodge')) return null;
    const { x, z } = this.feet;
    const away = Math.hypot(x - target.x, z - target.z) < 0.1 ? this.sideOf(position) : null;
    return this.walkTo(away ?? vec3(x * 2 - target.x, 0, z * 2 - target.z), 0);
  }

  private nearestCrawler(): Vec3 | null {
    const { x, z } = this.feet;
    const near = this.play.combat.crawlers.find(
      ({ isAway, position }) =>
        !isAway && Math.hypot(position.x - x, position.z - z) < CRAWLER_REACH,
    );
    return near?.position ?? null;
  }

  private punish(): PlayerIntent {
    const { brain, mover } = this.fight;
    if (!this.gets('punish') && brain.secondsInPhase < HESITATION) return NO_INTENT;
    const front = mover.ahead(1.6);
    const { x, z } = this.feet;
    const isClose = Math.hypot(mover.position.x - x, mover.position.z - z) < AXE_REACH;
    const isInFront = Math.hypot(front.x - x, front.z - z) < 1.3;
    if (isClose && isInFront) return { ...this.walkTo(mover.position, 0), attack: true };
    return this.walkTo(front, 0.1);
  }

  /** Sai da linha da investida, a não ser que um pilar já o proteja. */
  private sidestep(): PlayerIntent {
    if (!this.gets('dodge')) return NO_INTENT;
    const { mover } = this.fight;
    const { x, z } = this.feet;
    const [sin, cos] = [Math.sin(mover.facing), Math.cos(mover.facing)];
    const [dx, dz] = [x - mover.position.x, z - mover.position.z];
    const off = dx * cos - dz * sin;
    if (Math.abs(off) > 2.4 || dx * sin + dz * cos < 0) return NO_INTENT;
    const side = off >= 0 ? 1 : -1;
    return this.walkTo(vec3(x + cos * side * 3, 0, z - sin * side * 3), 0);
  }

  /** Onde esperar o próximo golpe: longe, ou onde ele se atordoa sozinho. */
  private position(): PlayerIntent {
    const { mover } = this.fight;
    const lures = this.gets('lure') ? this.lures() : [];
    const { position } = mover;
    const nearest = lures.toSorted((a, b) => flat(a, position) - flat(b, position))[0];
    if (!nearest) return this.keepAway(5);
    const distance = Math.max(0.1, flat(nearest, position));
    const beyond = this.fight.mover.pillars.length > 0 ? 2.4 : 3.2;
    const scale = beyond / distance;
    return this.walkTo(
      vec3(
        nearest.x + (nearest.x - position.x) * scale,
        0,
        nearest.z + (nearest.z - position.z) * scale,
      ),
      0.5,
    );
  }

  /** Pilares de pé e estalactites penduradas: o que derruba este chefe. */
  private lures(): readonly Vec3[] {
    const pillars = this.fight.mover.pillars.filter(({ isStanding }) => isStanding);
    const icicles = this.play.world.icicles.filter(({ phase }) => phase === 'hanging');
    return [
      ...pillars.map(({ element }) => element.position),
      ...icicles.map(({ hazard }) => hazard.position),
    ];
  }

  private keepAway(distance: number): PlayerIntent {
    const { position } = this.fight.mover;
    const apart = flat(this.feet, position);
    if (apart > distance + 1) return this.walkTo(position, 0);
    if (apart > distance) return NO_INTENT;
    return this.walkTo(this.sideOf(position), 0);
  }

  /** Um ponto ao lado: circula o chefe em vez de recuar até a borda. */
  private sideOf(center: Vec3): Vec3 {
    const { x, z } = this.feet;
    const [dx, dz] = [x - center.x, z - center.z];
    return vec3(x - dz + dx * 0.3, 0, z + dx + dz * 0.3);
  }

  private walkTo({ x, z }: Vec3, arrived: number): PlayerIntent {
    const feet = this.feet;
    const [dx, dz] = [x - feet.x, z - feet.z];
    const distance = Math.hypot(dx, dz);
    if (distance <= arrived || distance === 0) return NO_INTENT;
    const { yaw } = this.play.player.camera;
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const [ux, uz] = [dx / distance, dz / distance];
    return { ...NO_INTENT, move: { x: ux * cos - uz * sin, y: -ux * sin - uz * cos } };
  }

  private get feet(): Vec3 {
    return this.play.player.motor.state.position;
  }
}

const flat = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.z - b.z);
