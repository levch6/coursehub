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

/**
 * A machine translation of a course description into the site's language,
 * tied to the text it was made from: a changed description is translated again.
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

  /** SHA-256 (hex) of the description that was translated. */
  @Column('char', { length: 64 })
  sourceHash: string;

  @Column('text')
  description: string;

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
