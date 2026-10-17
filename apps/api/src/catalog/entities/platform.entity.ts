import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

export const PARSE_TYPES = ['api', 'scraping'] as const;
export type ParseType = (typeof PARSE_TYPES)[number];

/** A data source (Coursera, Prometheus…) with its sync schedule. */
@Entity('platforms')
export class Platform {
  @PrimaryGeneratedColumn('identity')
  id: number;

  @Column('text', { unique: true })
  code: string;

  @Column('text')
  name: string;

  @Column('text')
  baseUrl: string;

  @Column({ type: 'enum', enum: PARSE_TYPES, enumName: 'parse_type' })
  parseType: ParseType;

  @Column('text', { nullable: true })
  cronExpr: string | null;

  @Column('boolean', { default: true })
  isActive: boolean;

  /** Cap on courses per sync run. */
  @Column('int', { default: 2000 })
  maxCourses: number;

  @Column('timestamptz', { nullable: true })
  lastRunAt: Date | null;
}
