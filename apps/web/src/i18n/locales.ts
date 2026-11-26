/** Ukrainian lives at the bare paths, English under /en (the owner's scheme). */
export const LOCALES = ['uk', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'uk';
/** Remembers the visitor's language between visits. */
export const LOCALE_COOKIE = 'lang';

export const isLocale = (value: unknown): value is Locale =>
  typeof value === 'string' && (LOCALES as readonly string[]).includes(value);

/** BCP 47 tags for Intl formatting. */
export const INTL_LOCALE: Record<Locale, string> = {
  uk: 'uk-UA',
  en: 'en-GB',
};

/** A site path in the given language: `/courses` → `/en/courses`. */
export function localePath(locale: Locale, path: string): string {
  if (locale === DEFAULT_LOCALE) return path;
  return path === '/' ? '/en' : `/en${path}`;
}

/**
 * The language of a path and the path without its prefix. The proxy serves
 * Ukrainian pages from `/uk/...` internally, so the server may see that form
 * while the browser shows the bare path: both give the same logical path.
 */
export function splitLocale(pathname: string): {
  locale: Locale;
  path: string;
} {
  for (const locale of LOCALES) {
    if (pathname === `/${locale}` || pathname.startsWith(`/${locale}/`)) {
      return { locale, path: pathname.slice(locale.length + 1) || '/' };
    }
  }
  return { locale: DEFAULT_LOCALE, path: pathname };
}

/** A topic's name in the page's language; the Ukrainian one when no English name is set. */
export const categoryName = (
  category: { name: string; nameEn: string },
  locale: Locale,
): string => (locale === 'en' && category.nameEn) || category.name;
