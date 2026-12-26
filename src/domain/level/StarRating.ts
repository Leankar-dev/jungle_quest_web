export class StarRating {
  static readonly NONE = new StarRating(false, false, false);

  constructor(
    readonly completion: boolean,
    readonly exploration: boolean,
    readonly mastery: boolean,
  ) {}

  get count(): number {
    return [this.completion, this.exploration, this.mastery].filter(Boolean).length;
  }

  /** Estrela ganha nunca se perde: vale a união das tentativas. */
  merge(other: StarRating): StarRating {
    return new StarRating(
      this.completion || other.completion,
      this.exploration || other.exploration,
      this.mastery || other.mastery,
    );
  }
}
