import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { Course } from '../catalog/entities/course.entity.js';
import { numeric } from '../database/transformers.js';

/** What of a course is translated. */
export const TRANSLATED_FIELDS = ['description', 'title'] as const;
export type TranslatedField = (typeof TRANSLATED_FIELDS)[number];

/**
 * A machine translation of a course's description or title into a site
 * language, tied to the text it was made from: a changed text is translated again.
 */
@Entity('course_translations')
export class CourseTranslation {
  @PrimaryColumn('int')
  courseId: number;

  @ManyToOne(() => Course, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'course_id' })
  course: Relation<Course>;

  /** ISO 639-1 of the translation. */
  @PrimaryColumn('varchar', { length: 5 })
  lang: string;

  @PrimaryColumn('varchar', { length: 16 })
  field: TranslatedField;

  /** SHA-256 (hex) of the text that was translated. */
  @Column('char', { length: 64 })
  sourceHash: string;

  /** The translation. */
  @Column('text')
  text: string;

  @Column('varchar', { length: 32 })
  provider: string;

  @Column('timestamptz', { default: () => 'now()' })
  translatedAt: Date;
}

/** Characters sent to the translation provider per calendar month (its free tier is monthly). */
@Entity('translation_usage')
export class TranslationUsage {
  /** The first day of the month. */
  @PrimaryColumn('date')
  month: string;

  @Column('bigint', { default: 0, transformer: numeric })
  chars: number;
}
