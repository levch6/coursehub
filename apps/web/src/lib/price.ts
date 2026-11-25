import type { AccessType } from '@coursehub/contracts';
import { formatUah, pluralUk } from './format';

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
): PriceView {
  const { accessType, priceUah, listPriceUah } = course;
  if (accessType === 'free')
    return { kind: 'free', unit: 'навчання безкоштовне' };
  if (accessType === 'free_audit') {
    return {
      kind: 'free',
      unit:
        priceUah !== null
          ? `сертифікат ${formatUah(priceUah)}`
          : 'сертифікат платний',
    };
  }
  if (priceUah === null) {
    return {
      kind: 'unknown',
      label: `Ціна на ${platformName}`,
      unit:
        accessType === 'subscription'
          ? 'доступ за підпискою'
          : 'оплата на сайті платформи',
    };
  }
  const discount =
    listPriceUah !== null && listPriceUah > priceUah
      ? Math.max(1, Math.round((1 - priceUah / listPriceUah) * 100))
      : 0;
  return {
    kind: 'amount',
    amount: priceUah,
    unit: accessType === 'subscription' ? 'на місяць, підписка' : 'за курс',
    listAmount: discount > 0 ? listPriceUah : null,
    discount,
  };
}

/** Free counts as 0 ₴ when prices are compared; an unknown price takes no part. */
export function comparablePrice(course: PriceFields): number | null {
  if (course.accessType === 'free' || course.accessType === 'free_audit')
    return 0;
  return course.priceUah;
}

const ONES_MASCULINE = [
  '',
  'один',
  'два',
  'три',
  'чотири',
  'пʼять',
  'шість',
  'сім',
  'вісім',
  'девʼять',
];
const ONES_FEMININE = [
  '',
  'одна',
  'дві',
  'три',
  'чотири',
  'пʼять',
  'шість',
  'сім',
  'вісім',
  'девʼять',
];
const TEENS = [
  'десять',
  'одинадцять',
  'дванадцять',
  'тринадцять',
  'чотирнадцять',
  'пʼятнадцять',
  'шістнадцять',
  'сімнадцять',
  'вісімнадцять',
  'девʼятнадцять',
];
const TENS = [
  '',
  '',
  'двадцять',
  'тридцять',
  'сорок',
  'пʼятдесят',
  'шістдесят',
  'сімдесят',
  'вісімдесят',
  'девʼяносто',
];
const HUNDREDS = [
  '',
  'сто',
  'двісті',
  'триста',
  'чотириста',
  'пʼятсот',
  'шістсот',
  'сімсот',
  'вісімсот',
  'девʼятсот',
];

/** 0..999 in words; feminine for гривня and тисяча, masculine for мільйон. */
function triad(n: number, feminine: boolean): string[] {
  const words = [HUNDREDS[Math.floor(n / 100)]];
  const rest = n % 100;
  if (rest >= 10 && rest < 20) words.push(TEENS[rest - 10]);
  else {
    words.push(TENS[Math.floor(rest / 10)]);
    words.push((feminine ? ONES_FEMININE : ONES_MASCULINE)[rest % 10]);
  }
  return words.filter(Boolean);
}

/**
 * An amount in hryvnias written out, as a banknote states its value in words:
 * 444 → «чотириста сорок чотири гривні». Rounded to whole hryvnias.
 */
export function uahInWords(amount: number): string {
  const n = Math.round(Math.abs(amount));
  if (n === 0) return 'нуль гривень';
  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor((n % 1_000_000) / 1000);
  const units = n % 1000;
  const words: string[] = [];
  if (millions) {
    words.push(
      ...triad(millions, false),
      pluralUk(millions, 'мільйон', 'мільйони', 'мільйонів'),
    );
  }
  if (thousands) {
    words.push(
      ...triad(thousands, true),
      pluralUk(thousands, 'тисяча', 'тисячі', 'тисяч'),
    );
  }
  words.push(...triad(units, true), pluralUk(n, 'гривня', 'гривні', 'гривень'));
  return words.join(' ');
}
