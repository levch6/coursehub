import type { ScrapeRunStats } from '@coursehub/contracts';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Platform } from '../../catalog/entities/platform.entity.js';

export const SCRAPE_TRIGGERS = ['cron', 'manual'] as const;
const SCRAPE_STATUSES = [
  'queued',
  'running',
  'ok',
  'failed',
  'blocked',
  'aborted',
] as const;
export type ScrapeStatus = (typeof SCRAPE_STATUSES)[number];

/** One sync of one platform; its id is the runId passed through the queues. */
@Entity('scrape_runs')
@Index(['platformId', 'createdAt'])
// at most one open run per platform, enforced by the database
@Index('uq_scrape_runs_open_per_platform', ['platformId'], {
  unique: true,
  where: "status IN ('queued', 'running')",
})
export class ScrapeRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('int')
  platformId: number;

  @ManyToOne(() => Platform, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'platform_id' })
  platform: Relation<Platform>;

  @Column({ type: 'enum', enum: SCRAPE_TRIGGERS, enumName: 'scrape_trigger' })
  trigger: (typeof SCRAPE_TRIGGERS)[number];

  @Column({
    type: 'enum',
    enum: SCRAPE_STATUSES,
    enumName: 'scrape_status',
    default: 'queued',
  })
  status: ScrapeStatus;

  /** When the job was enqueued. */
  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @Column('timestamptz', { nullable: true })
  startedAt: Date | null;

  @Column('timestamptz', { nullable: true })
  finishedAt: Date | null;

  @Column('int', { default: 0 })
  found: number;

  @Column('int', { default: 0 })
  created: number;

  @Column('int', { default: 0 })
  updated: number;

  @Column('int', { default: 0 })
  errorsCount: number;

  /** Why the run failed or was aborted; shown to the admin. */
  @Column('text', { nullable: true })
  message: string | null;

  /** What the scraper measured (requests, statuses, pace, field coverage); from the final batch. */
  @Column('jsonb', { nullable: true })
  stats: ScrapeRunStats | null;

  /** Listed courses the scraper did not re-read (still fresh); from the final batch. */
  @Column('text', { array: true, default: () => "'{}'" })
  seenExternalIds: string[];

  /** Known once the final batch arrives. */
  @Column('int', { nullable: true })
  batchesTotal: number | null;

  /**
   * A demo run of this many courses: read in full and written to the catalog,
   * the platform's other courses left as they are. Null for a full run.
   */
  @Column('int', { nullable: true })
  sampleSize: number | null;

  /** Fields the source stopped giving in this run (`keepVanishedFields`): the owner gets a letter. */
  @Column('text', { array: true, default: () => "'{}'" })
  vanishedFields: string[];

  /** When the last batch was accepted: a run silent for too long is lost. */
  @Column('timestamptz', { nullable: true })
  lastActivityAt: Date | null;

  /** Indexes of processed ingest batches: guards against double processing on retries. */
  @Column('int', { array: true, default: () => "'{}'" })
  receivedBatches: number[];
}
