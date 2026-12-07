import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { ExchangeRates } from '../normalization/index.js';
import { ExchangeRate } from './entities/exchange-rate.entity.js';
import { NBU_RATES_URL, parseNbuRates } from './nbu.js';

/** The NBU publishes daily (not on holidays): older than this means the job is failing. */
export const STALE_RATES_MS = 4 * 24 * 60 * 60 * 1000;

@Injectable()
export class RatesService {
  private readonly logger = new Logger(RatesService.name);

  constructor(
    @InjectRepository(ExchangeRate)
    private readonly rates: Repository<ExchangeRate>,
  ) {}

  /** The most recent NBU rate of every currency: UAH for one unit. */
  async latest(): Promise<ExchangeRates> {
    const rows = await this.rates
      .createQueryBuilder('r')
      .distinctOn(['r.currency'])
      .orderBy('r.currency')
      .addOrderBy('r.rateDate', 'DESC')
      .getMany();
    const newest = rows
      .map((r) => r.rateDate)
      .sort()
      .at(-1);
    if (!newest) {
      this.logger.warn(
        'no NBU rates yet: courses priced in other currencies will fail',
      );
    } else if (Date.now() - Date.parse(newest) > STALE_RATES_MS) {
      this.logger.warn(`NBU rates are stale: the newest is from ${newest}`);
    }
    return Object.fromEntries(rows.map((r) => [r.currency, r.rateUah]));
  }

  /** Stores the official rates published by the NBU; returns the number of currencies. */
  async refreshFromNbu(): Promise<number> {
    const res = await fetch(NBU_RATES_URL, {
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`NBU responded with ${res.status}`);
    const rates = parseNbuRates(await res.json());
    if (rates.length === 0) throw new Error('NBU returned no rates');

    const fetchedAt = new Date();
    await this.rates.upsert(
      rates.map((rate) => ({ ...rate, fetchedAt })),
      ['currency', 'rateDate'],
    );
    this.logger.log(
      `NBU rates for ${rates[0]?.rateDate}: ${rates.length} currencies`,
    );
    return rates.length;
  }
}
