import type { AccessType, Money, RawCourse } from '@coursehub/contracts';

/** UAH per unit of a currency (NBU official rate). */
export type ExchangeRates = Readonly<Record<string, number>>;

/** To the 2 decimals of the numeric(…, 2) columns: compared after a database round-trip. */
export const round2 = (value: number): number => Math.round(value * 100) / 100;

/** Converts to UAH, rounded to kopiyky; unknown currency → null. */
export function toUah(
  money: Money | null | undefined,
  rates: ExchangeRates,
): number | null {
  if (!money) return null;
  const currency = money.currency.toUpperCase();
  const rate = currency === 'UAH' ? 1 : rates[currency];
  if (!rate) return null;
  return round2(money.amount * rate);
}

export function accessTypeOf(raw: RawCourse): AccessType {
  if (raw.isFree)
    return raw.price || raw.paidCertificate ? 'free_audit' : 'free';
  if (raw.price) return raw.subscription ? 'subscription' : 'paid';
  // no price and not marked free: shown as "price on the platform"
  return 'paid';
}
