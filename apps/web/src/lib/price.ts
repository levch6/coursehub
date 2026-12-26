import type { AccessType } from '@coursehub/contracts';
import type { Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { formatter } from './format';

/** What the visitor is told about a course's price, decided once for every place that shows it. */
export type PriceView =
  | {
      kind: 'amount';
      amount: number;
      /** What the amount buys: a course, a month of a subscription. */
      unit: string;
      /** The price before the platform's discount, when there is one. */
      listAmount: number | null;
      discount: number;
    }
  | { kind: 'free'; unit: string }
  | { kind: 'unknown'; label: string; unit: string };

export interface PriceFields {
  accessType: AccessType;
  priceUah: number | null;
  listPriceUah: number | null;
}

/**
 * Price truth first: an amount says what it covers, a free course says what the
 * certificate costs, and a price the platform does not publish is named as unknown.
 */
export function priceView(
  course: PriceFields,
  platformName: string,
  locale: Locale,
): PriceView {
  const t = messages[locale].price;
  const { accessType, priceUah, listPriceUah } = course;
  if (accessType === 'free') return { kind: 'free', unit: t.freeLearning };
  if (accessType === 'free_audit') {
    return {
      kind: 'free',
      unit:
        priceUah !== null
          ? t.certificate(formatter(locale).uah(priceUah))
          : t.certificatePaid,
    };
  }
  if (priceUah === null) {
    return {
      kind: 'unknown',
      label: t.onPlatform(platformName),
      unit: accessType === 'subscription' ? t.bySubscription : t.payOnPlatform,
    };
  }
  const discount =
    listPriceUah !== null && listPriceUah > priceUah
      ? Math.max(1, Math.round((1 - priceUah / listPriceUah) * 100))
      : 0;
  return {
    kind: 'amount',
    amount: priceUah,
    unit: accessType === 'subscription' ? t.perMonth : t.perCourse,
    listAmount: discount > 0 ? listPriceUah : null,
    discount,
  };
}

/**
 * A platform with regional prices, read from the scraper's server in Warsaw,
 * answers in złoty: the price is Poland's, not the visitor's.
 */
export const pricedForPoland = (course: { currency: string | null }): boolean =>
  course.currency === 'PLN';

/** Free counts as 0 ₴ when prices are compared; an unknown price takes no part. */
export function comparablePrice(course: PriceFields): number | null {
  if (course.accessType === 'free' || course.accessType === 'free_audit')
    return 0;
  return course.priceUah;
}
