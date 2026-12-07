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

const CODE: Record<Locale, string> = { en: 'EN', uk: 'UA' };
const pair =
  'flex h-9 items-center rounded-lg px-2 text-[0.8125rem] font-medium transition-colors';

/** Both codes, the current one marked; the other links to the same page in it. */
function Pair({
  locale,
  href,
  label,
}: {
  locale: Locale;
  href: string;
  label?: string;
}) {
  const other: Locale = locale === 'uk' ? 'en' : 'uk';
  const codes = (['en', 'uk'] as const).map((code) =>
    code === locale ? (
      <span
        key={code}
        aria-current="true"
        className={`${pair} text-foreground`}
      >
        {CODE[code]}
      </span>
    ) : (
      <Link
        key={code}
        href={href}
        hrefLang={other}
        lang={other}
        aria-label={label && `${CODE[other]}, ${label}`}
        onClick={() => remember(other)}
        className={`${pair} text-dim hover:text-foreground`}
      >
        {CODE[code]}
      </Link>
    ),
  );
  return <div className="flex">{codes}</div>;
}

/** The same page in the other language, query included. */
export function LanguageSwitch() {
  const locale = useLocale();
  const t = useMessages().language;
  const path = usePagePath();
  const query = useSearchParams().toString();
  const other: Locale = locale === 'uk' ? 'en' : 'uk';
  const href = `${localePath(other, path)}${query ? `?${query}` : ''}`;
  return <Pair locale={locale} href={href} label={t.switchLabel} />;
}

/** The streaming fallback: the other language's home page. */
export function LanguageSwitchFallback({ locale }: { locale: Locale }) {
  const other: Locale = locale === 'uk' ? 'en' : 'uk';
  return <Pair locale={locale} href={localePath(other, '/')} />;
}
