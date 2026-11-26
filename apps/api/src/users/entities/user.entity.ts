import {
  NOTIFICATION_FREQUENCIES,
  USER_ROLES,
  type NotificationFrequency,
  type UserRole,
} from '@coursehub/contracts';
import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Stored lowercased. */
  @Column('text', { unique: true })
  email: string;

  /** bcrypt hash; the password itself is never stored. */
  @Column('text')
  passwordHash: string;

  @Column('text', { nullable: true })
  fullName: string | null;

  @Column({
    type: 'enum',
    enum: USER_ROLES,
    enumName: 'user_role',
    default: 'user',
  })
  role: UserRole;

  @Column({
    type: 'enum',
    enum: NOTIFICATION_FREQUENCIES,
    enumName: 'notification_frequency',
    default: 'instant',
  })
  notifFrequency: NotificationFrequency;

  /** The language of the emails: the site's when the user signed up, then the profile's. */
  @Column('varchar', { length: 5, default: 'uk' })
  locale: string;

  /** Bumped on password change/reset: refresh tokens of older versions stop working. */
  @Column('int', { default: 0 })
  tokenVersion: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
