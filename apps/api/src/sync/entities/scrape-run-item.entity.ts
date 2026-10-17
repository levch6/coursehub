import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import type { NormalizedCourse } from '../../normalization/index.js';
import { ScrapeRun } from './scrape-run.entity.js';

/**
 * Staging: normalized courses of a run in progress. They reach `courses` only
 * when the whole run succeeds, so a failed run never touches the catalog.
 */
@Entity('scrape_run_items')
export class ScrapeRunItem {
  @PrimaryColumn('uuid')
  runId: string;

  @PrimaryColumn('text')
  externalId: string;

  @ManyToOne(() => ScrapeRun, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'run_id' })
  run: Relation<ScrapeRun>;

  @Column('jsonb')
  data: NormalizedCourse;
}
