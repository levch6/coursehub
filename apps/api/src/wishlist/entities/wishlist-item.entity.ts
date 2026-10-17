import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { Course } from '../../catalog/entities/course.entity.js';
import { numeric } from '../../database/transformers.js';
import { User } from '../../users/entities/user.entity.js';

@Entity('wishlist_items')
export class WishlistItem {
  @PrimaryColumn('uuid')
  userId: string;

  @PrimaryColumn('int')
  courseId: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<User>;

  @ManyToOne(() => Course, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'course_id' })
  course: Relation<Course>;

  /** Notify when the price drops below `basePriceUah`. */
  @Column('boolean', { default: true })
  alertEnabled: boolean;

  /** Price when the course was added: the reference for price-drop alerts. */
  @Column('numeric', {
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: numeric,
  })
  basePriceUah: number | null;

  @Column('timestamptz', { default: () => 'now()' })
  addedAt: Date;
}
