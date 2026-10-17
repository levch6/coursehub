import {
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  Column,
  type Relation,
} from 'typeorm';
import { Category } from './category.entity.js';
import { Platform } from './platform.entity.js';

/** A platform's category name → our category ("Data Science" on Coursera → "Аналіз даних"). */
@Entity('platform_category_map')
export class PlatformCategoryMap {
  @PrimaryColumn('int')
  platformId: number;

  @PrimaryColumn('text')
  externalName: string;

  @Column('int')
  categoryId: number;

  @ManyToOne(() => Platform, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'platform_id' })
  platform: Relation<Platform>;

  @ManyToOne(() => Category, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'category_id' })
  category: Relation<Category>;
}
