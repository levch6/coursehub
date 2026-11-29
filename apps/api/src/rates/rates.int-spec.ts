import type { DataSource } from 'typeorm';
import { createTestDataSource, resetDatabase } from '../test/test-database.js';
import { ExchangeRate } from './entities/exchange-rate.entity.js';
import { RatesService } from './rates.service.js';

const nbu = (rate: number, date: string) => [
  { r030: 840, txt: 'Долар США', rate, cc: 'USD', exchangedate: date },
  { r030: 978, txt: 'Євро', rate: rate + 7, cc: 'EUR', exchangedate: date },
];

/** NBU rates in the database: what every price conversion reads. */
describe('NBU rates (PostgreSQL)', () => {
  let ds: DataSource;
  let rates: RatesService;
  const realFetch = globalThis.fetch;
  /** What the NBU answers next. */
  let answer: () => Response;

  beforeAll(async () => {
    ds = await createTestDataSource();
    globalThis.fetch = () => Promise.resolve(answer());
  });
  afterAll(async () => {
    globalThis.fetch = realFetch;
    await ds.destroy();
  });

  beforeEach(async () => {
    await resetDatabase(ds);
    rates = new RatesService(ds.getRepository(ExchangeRate));
  });

  it('stores the published rates and converts at the newest of every currency', async () => {
    answer = () => Response.json(nbu(41.25, '27.11.2026'));
    expect(await rates.refreshFromNbu()).toBe(2);
    answer = () => Response.json(nbu(41.5, '28.11.2026'));
    await rates.refreshFromNbu();
    // a currency the NBU stopped publishing keeps its last rate
    await ds.getRepository(ExchangeRate).save({
      currency: 'PLN',
      rateDate: '2026-11-20',
      rateUah: 10.2,
    });

    expect(await rates.latest()).toEqual({ USD: 41.5, EUR: 48.5, PLN: 10.2 });
    expect(await ds.getRepository(ExchangeRate).count()).toBe(5);
  });

  it('takes the same day twice as one rate, corrected', async () => {
    answer = () => Response.json(nbu(41.25, '28.11.2026'));
    await rates.refreshFromNbu();
    answer = () => Response.json(nbu(41.3, '28.11.2026'));
    await rates.refreshFromNbu();
    expect(await ds.getRepository(ExchangeRate).count()).toBe(2);
    expect((await rates.latest()).USD).toBe(41.3);
  });

  it('fails the job (to be retried) when the NBU is down or sends nothing usable, keeping the old rates', async () => {
    answer = () => Response.json(nbu(41.25, '27.11.2026'));
    await rates.refreshFromNbu();

    answer = () => new Response('Service Unavailable', { status: 503 });
    await expect(rates.refreshFromNbu()).rejects.toThrow('503');
    answer = () => Response.json([{ cc: 'USD', rate: 'n/a' }]);
    await expect(rates.refreshFromNbu()).rejects.toThrow('no rates');
    expect((await rates.latest()).USD).toBe(41.25);
  });

  it('has nothing to convert with before the first download', async () => {
    expect(await rates.latest()).toEqual({});
  });
});
