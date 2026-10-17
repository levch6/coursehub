import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { ScrapeRun } from './scrape-run.entity.js';

@Entity('scrape_errors')
export class ScrapeError {
  @PrimaryGeneratedColumn('identity')
  id: number;

  @Column('uuid')
  runId: string;

  @ManyToOne(() => ScrapeRun, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'run_id' })
  run: Relation<ScrapeRun>;

  @Column('text', { nullable: true })
  externalId: string | null;

  @Column('text', { nullable: true })
  url: string | null;

  @Column('text')
  message: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
