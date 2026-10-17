import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** University or company that teaches courses; shared across platforms (IBM on Coursera and edX). */
@Entity('institutions')
export class Institution {
  @PrimaryGeneratedColumn('identity')
  id: number;

  @Column('text', { unique: true })
  name: string;

  @Column('text', { unique: true })
  slug: string;
}
