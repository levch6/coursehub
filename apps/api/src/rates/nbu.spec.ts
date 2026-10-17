import { parseNbuRates } from './nbu.js';

describe('parseNbuRates', () => {
  it('maps NBU rows and converts the date to ISO', () => {
    expect(
      parseNbuRates([
        {
          r030: 840,
          txt: 'Долар США',
          rate: 44.8625,
          cc: 'USD',
          exchangedate: '19.10.2026',
        },
        {
          r030: 978,
          txt: 'Євро',
          rate: 50.4977,
          cc: 'EUR',
          exchangedate: '19.10.2026',
        },
      ]),
    ).toEqual([
      { currency: 'USD', rateDate: '2026-10-19', rateUah: 44.8625 },
      { currency: 'EUR', rateDate: '2026-10-19', rateUah: 50.4977 },
    ]);
  });

  it('skips malformed rows', () => {
    expect(
      parseNbuRates([
        { cc: 'USD', rate: '44.86', exchangedate: '19.10.2026' },
        { cc: 'EUR', rate: 0, exchangedate: '19.10.2026' },
        { cc: 'GBP', rate: 59.8, exchangedate: '2026-10-19' },
        { rate: 11.5, exchangedate: '19.10.2026' },
      ]),
    ).toEqual([]);
  });

  it('rejects a payload that is not a list', () => {
    expect(() => parseNbuRates({ error: 'maintenance' })).toThrow(/array/);
  });
});
