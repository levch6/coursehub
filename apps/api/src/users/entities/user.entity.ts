import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const USER_ROLES = ['user', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const NOTIFICATION_FREQUENCIES = [
  'instant',
  'daily',
  'weekly',
  'never',
] as const;
export type NotificationFrequency = (typeof NOTIFICATION_FREQUENCIES)[number];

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

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
