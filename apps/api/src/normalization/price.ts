import type { AccessType, Money, RawCourse } from '@coursehub/contracts';

/** UAH per unit of a currency (NBU official rate). */
export type ExchangeRates = Readonly<Record<string, number>>;

/** Converts to UAH, rounded to kopiyky; unknown currency → null. */
export function toUah(
  money: Money | null | undefined,
  rates: ExchangeRates,
): number | null {
  if (!money) return null;
  const currency = money.currency.toUpperCase();
  const rate = currency === 'UAH' ? 1 : rates[currency];
  if (!rate) return null;
  return Math.round(money.amount * rate * 100) / 100;
}

export function accessTypeOf(raw: RawCourse): AccessType {
  if (raw.isFree) return raw.price ? 'free_audit' : 'free';
  if (raw.price) return raw.subscription ? 'subscription' : 'paid';
  // no price and not marked free: shown as "price on the platform"
  return 'paid';
}
