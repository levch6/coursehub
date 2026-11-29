import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import { Platform } from '../../catalog/entities/platform.entity.js';

/**
 * A course page that keeps failing (R-52): two dozen Coursera pages without
 * course data wrote the same errors every night and hid the new ones. After
 * three failures in a row the page rests a week (`retryAfter`); the scraper
 * skips it until then and reports it as seen. A read that works removes the
 * row. Kept by the ingest of every batch.
 */
@Entity('scrape_failing_pages')
export class ScrapeFailingPage {
  @PrimaryColumn('int')
  platformId: number;

  @ManyToOne(() => Platform, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'platform_id' })
  platform: Relation<Platform>;

  @PrimaryColumn('text')
  externalId: string;

  @Column('text', { nullable: true })
  url: string | null;

  /** Failures in a row. */
  @Column('int')
  failures: number;

  /** Not read again before this; null while it has failed fewer than three times. */
  @Column('timestamptz', { nullable: true })
  retryAfter: Date | null;

  @Column('text')
  lastMessage: string;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
