import type { AccessType } from '@coursehub/contracts';
import type { Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { pluralEn, pluralUk } from '@/i18n/plural';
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
function uahInWordsUk(amount: number): string {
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

const EN_ONES = [
  '',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
];
const EN_TENS = [
  '',
  '',
  'twenty',
  'thirty',
  'forty',
  'fifty',
  'sixty',
  'seventy',
  'eighty',
  'ninety',
];

/** 0..999 in English words: 444 → «four hundred forty-four». */
function triadEn(n: number): string[] {
  const words: string[] = [];
  if (n >= 100) words.push(EN_ONES[Math.floor(n / 100)], 'hundred');
  const rest = n % 100;
  if (rest >= 20) {
    words.push(
      EN_TENS[Math.floor(rest / 10)] +
        (rest % 10 ? `-${EN_ONES[rest % 10]}` : ''),
    );
  } else if (rest > 0) {
    words.push(EN_ONES[rest]);
  }
  return words;
}

function uahInWordsEn(amount: number): string {
  const n = Math.round(Math.abs(amount));
  if (n === 0) return 'zero hryvnias';
  const words: string[] = [];
  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor((n % 1_000_000) / 1000);
  if (millions) words.push(...triadEn(millions), 'million');
  if (thousands) words.push(...triadEn(thousands), 'thousand');
  words.push(...triadEn(n % 1000), pluralEn(n, 'hryvnia', 'hryvnias'));
  return words.join(' ');
}

/**
 * An amount in hryvnias written out, as a banknote states its value in words:
 * 444 → «чотириста сорок чотири гривні», «four hundred forty-four hryvnias».
 */
export const uahInWords = (amount: number, locale: Locale): string =>
  locale === 'en' ? uahInWordsEn(amount) : uahInWordsUk(amount);
