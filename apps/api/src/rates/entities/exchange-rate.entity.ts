import { Column, Entity, PrimaryColumn } from 'typeorm';
import { numeric } from '../../database/transformers.js';

/** Official NBU rate per day: UAH for one unit of the currency. */
@Entity('exchange_rates')
export class ExchangeRate {
  @PrimaryColumn('char', { length: 3 })
  currency: string;

  @PrimaryColumn('date')
  rateDate: string;

  @Column('numeric', { precision: 12, scale: 4, transformer: numeric })
  rateUah: number;

  @Column('timestamptz', { default: () => 'now()' })
  fetchedAt: Date;
}
