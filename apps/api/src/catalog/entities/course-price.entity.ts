import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { numeric } from '../../database/transformers.js';
import { Course } from './course.entity.js';

/** Price snapshot, written whenever a sync sees a new price: the source of price history charts. */
@Entity('course_prices')
@Index(['courseId', 'capturedAt'])
export class CoursePrice {
  @PrimaryGeneratedColumn('identity')
  id: number;

  @Column('int')
  courseId: number;

  @ManyToOne(() => Course, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'course_id' })
  course: Relation<Course>;

  @Column('numeric', {
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: numeric,
  })
  priceOriginal: number | null;

  @Column('char', { length: 3, nullable: true })
  currency: string | null;

  @Column('numeric', {
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: numeric,
  })
  priceUah: number | null;

  @Column('timestamptz', { default: () => 'now()' })
  capturedAt: Date;

  /** Written by the admin's price-drop simulation, not seen on the platform. */
  @Column('boolean', { default: false })
  simulated: boolean;
}
