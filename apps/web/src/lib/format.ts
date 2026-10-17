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
const longDate = new Intl.DateTimeFormat('uk-UA', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const languageNames = new Intl.DisplayNames(['uk'], { type: 'language' });

export const formatUah = (amount: number) =>
  `${uah.format(Math.round(amount))} ₴`;

export const formatCount = (count: number) => compact.format(count);

export const formatRating = (rating: number) => oneDecimal.format(rating);

export const formatDate = (iso: string) => longDate.format(new Date(iso));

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
  paid: 'Разова оплата',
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

/** Brand-ish colors for platform markers. */
export const PLATFORM_COLORS: Record<string, string> = {
  coursera: '#0056d2',
  udemy: '#a435f0',
  edx: '#d23228',
  prometheus: '#f05a28',
  edera: '#16a34a',
};

export const FREQUENCY_LABELS: Record<NotificationFrequency, string> = {
  instant: 'Одразу, щойно ціна знизиться',
  daily: 'Щоденний дайджест',
  weekly: 'Щотижневий дайджест',
  never: 'Не надсилати листи',
};
