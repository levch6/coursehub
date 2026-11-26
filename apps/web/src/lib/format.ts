import { INTL_LOCALE, type Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';

export { pluralUk } from '@/i18n/plural';

/**
 * Dates always in Kyiv time: the server renders in UTC, the browser in its own
 * zone, and a different text on each side breaks hydration.
 */
const TIME_ZONE = 'Europe/Kyiv';

type DateInput = string | number | Date;

export interface Formatter {
  /** 1 234 ₴ */
  uah(amount: number): string;
  /** A price in the platform's own currency: «39,99 PLN». */
  money(amount: number, currency: string): string;
  /** The number alone, for layouts that set the hryvnia sign apart. */
  amount(amount: number): string;
  count(count: number): string;
  rating(rating: number): string;
  date(value: DateInput): string;
  shortDate(value: DateInput): string;
  shortDateTime(value: DateInput): string;
  dateTime(value: DateInput): string;
  hours(hours: number): string;
  /** A language code in the page's language: «Англійська», «English». */
  language(code: string): string;
  /** «12 курсів», «12 courses». */
  courses(n: number): string;
}

function create(locale: Locale): Formatter {
  const tag = INTL_LOCALE[locale];
  const t = messages[locale];
  const whole = new Intl.NumberFormat(tag, { maximumFractionDigits: 0 });
  const compact = new Intl.NumberFormat(tag, {
    notation: 'compact',
    maximumFractionDigits: 1,
  });
  const decimal = new Intl.NumberFormat(tag, { maximumFractionDigits: 1 });
  const oneDecimal = new Intl.NumberFormat(tag, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const money = new Intl.NumberFormat(tag, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  const longDate = new Intl.DateTimeFormat(tag, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: TIME_ZONE,
  });
  const shortDate = new Intl.DateTimeFormat(tag, {
    day: 'numeric',
    month: 'short',
    timeZone: TIME_ZONE,
  });
  const shortDateTime = new Intl.DateTimeFormat(tag, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: TIME_ZONE,
  });
  const fullDateTime = new Intl.DateTimeFormat(tag, {
    dateStyle: 'medium',
    timeStyle: 'medium',
    timeZone: TIME_ZONE,
  });
  const languageNames = new Intl.DisplayNames([locale], { type: 'language' });

  return {
    uah: (amount) => `${whole.format(Math.round(amount))} ₴`,
    money: (amount, currency) => `${money.format(amount)} ${currency}`,
    amount: (amount) => whole.format(Math.round(amount)),
    count: (count) => compact.format(count),
    rating: (rating) => oneDecimal.format(rating),
    date: (value) => longDate.format(new Date(value)),
    shortDate: (value) => shortDate.format(new Date(value)),
    shortDateTime: (value) => shortDateTime.format(new Date(value)),
    dateTime: (value) => fullDateTime.format(new Date(value)),
    hours: (hours) =>
      hours < 1
        ? t.units.minutes(String(Math.round(hours * 60)))
        : t.units.hours(
            decimal.format(hours >= 10 ? Math.round(hours) : hours),
          ),
    language: (code) => {
      const name = languageNames.of(code) ?? code;
      return name.charAt(0).toUpperCase() + name.slice(1);
    },
    courses: (n) => t.units.courses(n, whole.format(n)),
  };
}

const formatters = new Map<Locale, Formatter>();

/** The page language's formatters (built once per language). */
export function formatter(locale: Locale): Formatter {
  let found = formatters.get(locale);
  if (!found) {
    found = create(locale);
    formatters.set(locale, found);
  }
  return found;
}

/**
 * The platform's engraved ink (a CSS variable per platform, lifted for the dark theme);
 * a platform added later falls back to the muted ink until it gets its own.
 */
export const platformInk = (code: string) =>
  `var(--platform-${code}, var(--muted))`;

// The admin panel is Ukrainian only: its shorthands.
const ukFormat = formatter('uk');
export const formatUah = ukFormat.uah;
export const formatCount = ukFormat.count;
export const formatShortDateTime = ukFormat.shortDateTime;
export const formatDateTime = ukFormat.dateTime;
