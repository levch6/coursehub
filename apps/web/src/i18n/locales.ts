/**
 * The site's languages. Every page lives under its language's prefix (the
 * owner's scheme): Ukrainian under `/ua`, English under `/en`; an address
 * without one is sent to the visitor's language (see `negotiate.ts`).
 */
export const LOCALES = ['uk', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
/** Only where no page says which language it is in: English, the shared one. */
export const FALLBACK_LOCALE: Locale = 'en';
/** The language the visitor picked with the switch; it outranks their country. */
export const LOCALE_COOKIE = 'chosen_lang';

export const isLocale = (value: unknown): value is Locale =>
  typeof value === 'string' && (LOCALES as readonly string[]).includes(value);

/**
 * The address prefix of each language. Ukrainian shows as `/ua` (the owner's
 * choice) while the page itself says `uk`, the language's code; the proxy serves
 * `/ua/...` from the internal `/uk/...` routes.
 */
const LOCALE_SEGMENT: Record<Locale, string> = { uk: 'ua', en: 'en' };

/** BCP 47 tags for Intl formatting. */
export const INTL_LOCALE: Record<Locale, string> = {
  uk: 'uk-UA',
  en: 'en-GB',
};

/** A site path in the given language: `/courses` → `/ua/courses`, `/en/courses`. */
export function localePath(locale: Locale, path: string): string {
  const prefix = `/${LOCALE_SEGMENT[locale]}`;
  return path === '/' ? prefix : `${prefix}${path}`;
}

/** The language of an address prefix: `ua`, or `uk` of the internal routes, or `en`. */
export function segmentLocale(segment: string | undefined): Locale | null {
  if (segment === LOCALE_SEGMENT.uk) return 'uk';
  return isLocale(segment) ? segment : null;
}

/**
 * The language of a path and the path without its prefix. The browser shows
 * `/ua/...` while the server renders `/uk/...`: both give the same logical path.
 */
export function splitLocale(pathname: string): {
  locale: Locale;
  path: string;
} {
  const segment = pathname.split('/')[1] ?? '';
  const locale = segmentLocale(segment);
  if (!locale) return { locale: FALLBACK_LOCALE, path: pathname };
  return { locale, path: pathname.slice(segment.length + 1) || '/' };
}

/** Platforms with a Ukrainian name, as they write it in Latin letters themselves. */
const PLATFORM_NAMES_EN: Record<string, string> = { diia: 'Diia.Osvita' };

export const platformName = (
  platform: { code: string; name: string },
  locale: Locale,
): string =>
  (locale === 'en' && PLATFORM_NAMES_EN[platform.code]) || platform.name;

/** A topic's name in the page's language; the Ukrainian one when no English name is set. */
export const categoryName = (
  category: { name: string; nameEn: string },
  locale: Locale,
): string => (locale === 'en' && category.nameEn) || category.name;

/** A course's title on the page: the English site shows Ukrainian titles in English. */
export const courseTitle = (
  course: { title: string; titleEn: string | null },
  locale: Locale,
): string => (locale === 'en' && course.titleEn) || course.title;
