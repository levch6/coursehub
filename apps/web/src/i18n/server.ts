import { lang } from 'next/root-params';
import { DEFAULT_LOCALE, isLocale, type Locale } from './locales';
import { messages, type Messages } from './messages';

/** The page's language, from the `[lang]` root segment (any server component, cached functions too). */
export async function getLocale(): Promise<Locale> {
  const value = await lang();
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

export async function getMessages(): Promise<Messages> {
  return messages[await getLocale()];
}
