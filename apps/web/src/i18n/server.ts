import { lang } from 'next/root-params';
import { FALLBACK_LOCALE, isLocale, type Locale } from './locales';

/** The page's language, from the `[lang]` root segment (any server component, cached functions too). */
export async function getLocale(): Promise<Locale> {
  const value = await lang();
  return isLocale(value) ? value : FALLBACK_LOCALE;
}
