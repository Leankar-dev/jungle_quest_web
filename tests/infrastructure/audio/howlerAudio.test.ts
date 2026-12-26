import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { vec3 } from '@domain/shared/Vec3';
import { HowlerAudio } from '@infrastructure/audio/HowlerAudio';

const { howls, FakeHowl, mute } = vi.hoisted(() => {
  interface Options {
    src: string[];
    loop?: boolean;
    html5?: boolean;
    preload?: boolean;
    onend?: () => void;
  }
  const howls: InstanceType<typeof FakeHowl>[] = [];
  /** O bastante do Howler para ver o que foi pedido a ele. */
  class FakeHowl {
    level = 0;
    isPlaying = false;
    isFading = false;
    status: 'loaded' | 'loading' | 'unloaded';
    plays = 0;
    readonly rates: number[] = [];
    readonly levels: number[] = [];
    private readonly waiting = new Map<string, () => void>();
    constructor(readonly options: Options) {
      this.status = options.preload === false ? 'unloaded' : 'loaded';
      howls.push(this);
    }
    state = () => this.status;
    playing = () => this.isPlaying;
    load = () => {
      this.status = 'loading';
    };
    once = (event: string, run: () => void) => this.waiting.set(event, run);
    off = (event: string) => this.waiting.delete(event);
    fire(event: string): void {
      if (event === 'fade') this.isFading = false;
      const run = this.waiting.get(event);
      this.waiting.delete(event);
      run?.();
    }
    finishLoad(): void {
      this.status = 'loaded';
      this.fire('load');
    }
    play = () => {
      this.isPlaying = true;
      return ++this.plays;
    };
    stop = () => {
      this.isPlaying = false;
    };
    volume = (level?: number) => {
      if (level !== undefined) {
        this.level = level;
        this.levels.push(level);
      }
      return this.level;
    };
    fade = (_from: number, to: number) => {
      // Como o de verdade: interromper uma transição também avisa que ela "terminou".
      if (this.isFading) this.fire('fade');
      this.isFading = true;
      this.level = to;
    };
    stereo = () => this;
    rate = (value: number) => this.rates.push(value);
  }
  return { howls, FakeHowl, mute: vi.fn() };
});
vi.mock('howler', () => ({ Howl: FakeHowl, Howler: { mute } }));

const loopOf = (path: string) => {
  const howl = howls.find(({ options }) => options.src[0]?.includes(path));
  if (!howl) throw new Error(`Sem laço ${path}`);
  return howl;
};
const create = () =>
  new HowlerAudio({
    urlOf: (path) => path,
    listener: () => ({ position: vec3(0, 0, 0), target: vec3(0, 0, -1) }),
    effects: ['star', 'jump'],
    interface: ['ui_click'],
  });

describe('HowlerAudio', () => {
  beforeEach(() => {
    howls.length = 0;
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('laços: OGG antes do MP3 e em Web Audio', () => {
    create().playMusic('forest');
    expect(loopOf('music/forest').options).toMatchObject({
      src: ['audio/music/forest.ogg', 'audio/music/forest.mp3'],
      html5: false,
      loop: true,
    });
  });

  it('a música antiga só sai quando a nova já pode tocar', () => {
    const audio = create();
    audio.playMusic('forest');
    loopOf('music/forest').finishLoad();
    audio.playMusic('boss');
    expect(loopOf('music/forest').level).toBe(1);
    loopOf('music/boss').finishLoad();
    expect(loopOf('music/boss')).toMatchObject({ isPlaying: true, level: 1 });
    expect(loopOf('music/forest')).toMatchObject({ isPlaying: true, level: 0 });
    loopOf('music/forest').fire('fade');
    expect(loopOf('music/forest').isPlaying).toBe(false);
  });

  it('pedidos trocados durante o carregamento: vale o último', () => {
    const audio = create();
    audio.playMusic('forest');
    audio.playMusic('desert');
    loopOf('music/desert').finishLoad();
    loopOf('music/forest').finishLoad();
    expect(loopOf('music/forest').isPlaying).toBe(false);
    expect(loopOf('music/desert').isPlaying).toBe(true);
  });

  it('voltar no meio da transição não deixa a música parar depois', () => {
    const audio = create();
    audio.playMusic('forest');
    loopOf('music/forest').finishLoad();
    audio.playMusic('boss');
    loopOf('music/boss').finishLoad();
    audio.playMusic('forest');
    loopOf('music/forest').fire('fade');
    expect(loopOf('music/forest')).toMatchObject({ isPlaying: true, level: 1 });
  });

  it('cada canal tem o seu volume', () => {
    const audio = create();
    audio.playMusic('forest');
    audio.playAmbience('forest');
    loopOf('music/forest').finishLoad();
    loopOf('ambience/forest').finishLoad();
    audio.setVolume('music', 0.2);
    audio.setVolume('ambience', 0.4);
    audio.setVolume('effects', 0.5);
    audio.setVolume('interface', 0.1);
    audio.playEffect('star', undefined, { volume: 0.5, pitch: 1.05 });
    audio.playInterface('ui_click');
    expect(loopOf('music/forest').level).toBe(0.2);
    expect(loopOf('ambience/forest').level).toBe(0.4);
    expect(loopOf('star').levels).toEqual([0.25]);
    expect(loopOf('star').rates).toEqual([1.05]);
    expect(loopOf('ui_click').levels).toEqual([0.1]);
  });

  it('nos momentos importantes a música cai 40% e depois volta', () => {
    const audio = create();
    audio.playMusic('forest');
    loopOf('music/forest').finishLoad();
    audio.duckMusic(2);
    expect(loopOf('music/forest').level).toBeCloseTo(0.6);
    vi.advanceTimersByTime(2000);
    expect(loopOf('music/forest').level).toBe(1);
    audio.duckMusic(Infinity);
    vi.advanceTimersByTime(60_000);
    expect(loopOf('music/forest').level).toBeCloseTo(0.6);
    audio.duckMusic(0);
    expect(loopOf('music/forest').level).toBe(1);
  });

  it('limita sons iguais ao mesmo tempo, e libera quando terminam', () => {
    const audio = create();
    const star = loopOf('star');
    audio.playEffect('star');
    audio.playEffect('star');
    expect(star.plays).toBe(1);
    for (let i = 0; i < 9; i++) {
      vi.advanceTimersByTime(50);
      audio.playEffect('star');
    }
    expect(star.plays).toBe(4);
    star.options.onend?.();
    audio.playEffect('star');
    expect(star.plays).toBe(5);
    audio.playEffect('jump');
    expect(loopOf('jump').plays).toBe(1);
  });

  it('longe demais não ocupa lugar, e a aba escondida cala tudo', () => {
    const audio = create();
    audio.playEffect('star', vec3(0, 0, -90));
    expect(loopOf('star').plays).toBe(0);
    audio.setMuted(true);
    expect(mute).toHaveBeenLastCalledWith(true);
  });
});
