import type {
  AccessType,
  CourseLevel,
  CourseSort,
  NotificationFrequency,
} from '@coursehub/contracts';

const uah = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat('uk-UA', {
  notation: 'compact',
  maximumFractionDigits: 1,
});
const decimal = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 1 });
const oneDecimal = new Intl.NumberFormat('uk-UA', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
/**
 * Dates always in Kyiv time: the server renders in UTC, the browser in its own
 * zone, and a different text on each side breaks hydration.
 */
const TIME_ZONE = 'Europe/Kyiv';
const longDate = new Intl.DateTimeFormat('uk-UA', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: TIME_ZONE,
});
const shortDate = new Intl.DateTimeFormat('uk-UA', {
  day: 'numeric',
  month: 'short',
  timeZone: TIME_ZONE,
});
const shortDateTime = new Intl.DateTimeFormat('uk-UA', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: TIME_ZONE,
});
const fullDateTime = new Intl.DateTimeFormat('uk-UA', {
  dateStyle: 'medium',
  timeStyle: 'medium',
  timeZone: TIME_ZONE,
});
const languageNames = new Intl.DisplayNames(['uk'], { type: 'language' });

export const formatUah = (amount: number) =>
  `${uah.format(Math.round(amount))} ₴`;

const money = new Intl.NumberFormat('uk-UA', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** A price in the platform's own currency: «39,99 PLN». */
export const formatMoney = (amount: number, currency: string) =>
  `${money.format(amount)} ${currency}`;

/** The number alone, for layouts that set the hryvnia sign apart. */
export const formatAmount = (amount: number) => uah.format(Math.round(amount));

export const formatCount = (count: number) => compact.format(count);

export const formatRating = (rating: number) => oneDecimal.format(rating);

type DateInput = string | number | Date;

export const formatDate = (value: DateInput) =>
  longDate.format(new Date(value));

export const formatShortDate = (value: DateInput) =>
  shortDate.format(new Date(value));

export const formatShortDateTime = (value: DateInput) =>
  shortDateTime.format(new Date(value));

export const formatDateTime = (value: DateInput) =>
  fullDateTime.format(new Date(value));

export function formatHours(hours: number): string {
  if (hours < 1) return `${Math.round(hours * 60)} хв`;
  return `${decimal.format(hours >= 10 ? Math.round(hours) : hours)} год`;
}

export function languageLabel(code: string): string {
  const name = languageNames.of(code) ?? code;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function pluralUk(
  n: number,
  one: string,
  few: string,
  many: string,
): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export const coursesCount = (n: number) =>
  `${uah.format(n)} ${pluralUk(n, 'курс', 'курси', 'курсів')}`;

export const LEVEL_LABELS: Record<CourseLevel, string> = {
  beginner: 'Початковий',
  intermediate: 'Середній',
  advanced: 'Поглиблений',
  mixed: 'Для всіх рівнів',
};

export const ACCESS_LABELS: Record<AccessType, string> = {
  free: 'Безкоштовно',
  free_audit: 'Безкоштовно, сертифікат платний',
  paid: 'Оплата за курс',
  subscription: 'За підпискою',
};

export const SORT_LABELS: Record<CourseSort, string> = {
  relevance: 'За релевантністю',
  popular: 'Популярні',
  rating: 'За рейтингом',
  price_asc: 'Спочатку дешевші',
  price_desc: 'Спочатку дорожчі',
  newest: 'Нові',
};

/**
 * The platform's engraved ink (a CSS variable per platform, lifted for the dark theme);
 * a platform added later falls back to the muted ink until it gets its own.
 */
export const platformInk = (code: string) =>
  `var(--platform-${code}, var(--muted))`;

export const FREQUENCY_LABELS: Record<NotificationFrequency, string> = {
  instant: 'Одразу, щойно ціна знизиться',
  daily: 'Щоденний дайджест',
  weekly: 'Щотижневий дайджест',
  never: 'Не надсилати листи',
};
