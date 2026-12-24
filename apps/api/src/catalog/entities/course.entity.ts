import {
  ACCESS_TYPES,
  COURSE_LEVELS,
  type AccessType,
  type CourseLevel,
} from '@coursehub/contracts';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  JoinTable,
  ManyToMany,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  type Relation,
} from 'typeorm';
import { numeric } from '../../database/transformers.js';
import { Category } from './category.entity.js';
import { Institution } from './institution.entity.js';
import { Platform } from './platform.entity.js';
import type { CourseTranslation } from '../../translation/translation.entities.js';

@Entity('courses')
@Unique('uq_courses_platform_external_id', ['platformId', 'externalId'])
export class Course {
  @PrimaryGeneratedColumn('identity')
  id: number;

  @Column('int')
  platformId: number;

  @ManyToOne(() => Platform, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'platform_id' })
  platform: Relation<Platform>;

  /** Id within the platform: the upsert key together with platformId. */
  @Column('text')
  externalId: string;

  @Column('text')
  url: string;

  @Column('text')
  title: string;

  @Column('text', { nullable: true })
  description: string | null;

  @Column('text', { array: true, default: () => "'{}'" })
  syllabus: string[];

  /** ISO 639-1. */
  @Index()
  @Column('text', { nullable: true })
  language: string | null;

  @Index()
  @Column({
    type: 'enum',
    enum: COURSE_LEVELS,
    enumName: 'course_level',
    nullable: true,
  })
  level: CourseLevel | null;

  @Column('numeric', {
    precision: 7,
    scale: 2,
    nullable: true,
    transformer: numeric,
  })
  durationHours: number | null;

  @Column('text', { nullable: true })
  durationText: string | null;

  @Index()
  @Column('numeric', {
    precision: 3,
    scale: 2,
    nullable: true,
    transformer: numeric,
  })
  rating: number | null;

  @Column('int', { nullable: true })
  ratingsCount: number | null;

  @Column('text', { array: true, default: () => "'{}'" })
  instructors: string[];

  @Column('int', { nullable: true })
  institutionId: number | null;

  @ManyToOne(() => Institution, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'institution_id' })
  institution: Relation<Institution> | null;

  @Column('text', { nullable: true })
  imageUrl: string | null;

  /** Category names as the platform uses them; mapped to `categories` via platform_category_map. */
  @Column('text', { array: true, default: () => "'{}'" })
  sourceCategories: string[];

  @ManyToMany(() => Category)
  @JoinTable({
    name: 'course_categories',
    joinColumn: { name: 'course_id' },
    inverseJoinColumn: { name: 'category_id' },
  })
  categories: Relation<Category[]>;

  @Column('boolean', { default: false })
  hasCertificate: boolean;

  @Index()
  @Column({ type: 'enum', enum: ACCESS_TYPES, enumName: 'access_type' })
  accessType: AccessType;

  @Column('boolean', { nullable: true })
  selfPaced: boolean | null;

  @Column('date', { nullable: true })
  nextStartDate: string | null;

  @Column('numeric', {
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: numeric,
  })
  priceOriginal: number | null;

  @Column('char', { length: 3, nullable: true })
  currency: string | null;

  /** 0 for free courses; per month for subscriptions; certificate price for free_audit. */
  @Index()
  @Column('numeric', {
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: numeric,
  })
  priceUah: number | null;

  @Column('numeric', {
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: numeric,
  })
  listPriceUah: number | null;

  @Column('timestamptz', { default: () => 'now()' })
  firstSeenAt: Date;

  @Column('timestamptz', { default: () => 'now()' })
  lastSeenAt: Date;

  /** When the course's details were last read (a run may only see it listed, ADR-0012). */
  @Column('timestamptz', { default: () => 'now()' })
  fetchedAt: Date;

  /** Successful syncs in a row that did not see the course. */
  @Column('int', { default: 0 })
  missedRuns: number;

  /** Normalized title + instructors: finds the same course on other platforms. */
  @Index()
  @Column('text', { nullable: true })
  dedupKey: string | null;

  /** Not seen by the last syncs; hidden from the catalog, never deleted. */
  @Column('boolean', { default: false })
  isStale: boolean;

  /** Full source payload: normalization can be recomputed without re-scraping. */
  @Column('jsonb')
  raw: object;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  /**
   * When what its page says last changed (`pageChanged()`), set by the catalog
   * writer: not every write, which is what `@UpdateDateColumn` would record.
   */
  @Column('timestamptz', { default: () => 'now()' })
  updatedAt: Date;

  /** The Ukrainian translation, when a query joins it (search indexing); not a column. */
  translation?: CourseTranslation;

  /** The English translation of a Ukrainian description, the same way. */
  translationEn?: CourseTranslation;

  /** The English translation of a Ukrainian title, when a query joins it; not a column. */
  titleEn?: CourseTranslation;
}
