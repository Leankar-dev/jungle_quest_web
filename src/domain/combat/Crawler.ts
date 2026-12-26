import { type EntityId } from '@domain/shared/ids';
import { Health } from './Health';

export const CRAWLER_HEALTH = 2;
const DAMAGE_PER_HIT = 1;

/** Golpe de machado ou pulo em cima. */
export type CrawlerHitSource = 'axe' | 'stomp';

export type CrawlerEvent =
  | {
      readonly type: 'EnemyHurt';
      readonly id: EntityId;
      readonly source: CrawlerHitSource;
      readonly healthLeft: number;
    }
  | { readonly type: 'EnemyDefeated'; readonly id: EntityId };

export interface CrawlerChange {
  readonly crawler: Crawler;
  readonly events: readonly CrawlerEvent[];
}

/** Entidade: dois rastejantes com a mesma vida continuam sendo diferentes, por causa do `id`. */
export class Crawler {
  private constructor(
    readonly id: EntityId,
    readonly health: Health,
  ) {}

  static spawn(id: EntityId): Crawler {
    return new Crawler(id, Health.full(CRAWLER_HEALTH));
  }

  get isDefeated(): boolean {
    return this.health.isDepleted;
  }

  hit(source: CrawlerHitSource): CrawlerChange {
    if (this.isDefeated) return { crawler: this, events: [] };
    const crawler = new Crawler(this.id, this.health.damage(DAMAGE_PER_HIT));
    const hurt: CrawlerEvent = {
      type: 'EnemyHurt',
      id: this.id,
      source,
      healthLeft: crawler.health.current,
    };
    return {
      crawler,
      events: crawler.isDefeated ? [hurt, { type: 'EnemyDefeated', id: this.id }] : [hurt],
    };
  }
}
