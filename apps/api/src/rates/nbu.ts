export const NBU_RATES_URL =
  'https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?json';

export interface NbuRate {
  currency: string;
  /** YYYY-MM-DD. */
  rateDate: string;
  rateUah: number;
}

interface NbuRow {
  cc?: unknown;
  rate?: unknown;
  exchangedate?: unknown;
}

/**
 * NBU JSON ({ cc: "USD", rate: 44.8625, exchangedate: "19.10.2026" }) → rates.
 * Rows of an unexpected shape are skipped rather than failing the whole update.
 */
export function parseNbuRates(payload: unknown): NbuRate[] {
  if (!Array.isArray(payload)) {
    throw new Error('NBU: expected an array of rates');
  }
  return payload.flatMap((row: NbuRow) => {
    const date =
      typeof row.exchangedate === 'string'
        ? /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(row.exchangedate)
        : null;
    if (
      typeof row.cc !== 'string' ||
      !/^[A-Z]{3}$/.test(row.cc) ||
      typeof row.rate !== 'number' ||
      !(row.rate > 0) ||
      !date
    ) {
      return [];
    }
    return [
      {
        currency: row.cc,
        rateDate: `${date[3]}-${date[2]}-${date[1]}`,
        rateUah: row.rate,
      },
    ];
  });
}
