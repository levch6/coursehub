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
export const SCRAPE_STATUSES = [
  'queued',
  'running',
  'ok',
  'failed',
  'aborted',
] as const;
export type ScrapeStatus = (typeof SCRAPE_STATUSES)[number];

/** One sync of one platform; its id is the runId passed through the queues. */
@Entity('scrape_runs')
@Index(['platformId', 'createdAt'])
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
}
