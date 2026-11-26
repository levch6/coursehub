'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useLocale, useMessages, usePagePath } from '@/i18n/client';
import { LOCALE_COOKIE, localePath, type Locale } from '@/i18n/locales';

const YEAR = 365 * 24 * 60 * 60;

/** The switch is a choice: it outranks the country for addresses without a language. */
const remember = (locale: Locale) => {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${YEAR}; samesite=lax`;
};

/** The same page in the other language, query included. */
export function LanguageSwitch({ className = '' }: { className?: string }) {
  const locale = useLocale();
  const t = useMessages().language;
  const path = usePagePath();
  const query = useSearchParams().toString();
  const other: Locale = locale === 'uk' ? 'en' : 'uk';
  const href = `${localePath(other, path)}${query ? `?${query}` : ''}`;
  return (
    <Link
      href={href}
      hrefLang={other}
      lang={other}
      aria-label={t.switchLabel}
      onClick={() => remember(other)}
      className={className}
    >
      {t.other}
    </Link>
  );
}

/** The streaming fallback: the other language's home page. */
export function LanguageSwitchFallback({
  locale,
  className = '',
}: {
  locale: Locale;
  className?: string;
}) {
  const other: Locale = locale === 'uk' ? 'en' : 'uk';
  return (
    <Link
      href={localePath(other, '/')}
      hrefLang={other}
      lang={other}
      onClick={() => remember(other)}
      className={className}
    >
      {other === 'en' ? 'English' : 'Українська'}
    </Link>
  );
}
