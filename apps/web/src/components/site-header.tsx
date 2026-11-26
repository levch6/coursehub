import Link from 'next/link';
import { Suspense, type CSSProperties } from 'react';
import { localePath, type Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { LanguageSwitch, LanguageSwitchFallback } from './language-switch';
import { HeaderSearch, NavLinks } from './site-nav';
import { UserMenu } from './user-menu';

/** The seal: a guilloche rosette with the hryvnia sign, as in the corner of a note. */
function Seal() {
  return (
    <span aria-hidden className="relative grid size-9 place-items-center">
      <span
        className="rosette absolute inset-0 opacity-70"
        style={{ '--ink': 'var(--shell-muted)' } as CSSProperties}
      />
      <span className="relative text-sm font-bold">₴</span>
    </span>
  );
}

const switchClass =
  'flex h-10 items-center rounded-lg px-2 text-sm text-shell-muted transition-colors hover:text-shell-foreground';

export function SiteHeader({ locale }: { locale: Locale }) {
  const t = messages[locale].nav;
  // logical paths: the links add the language prefix
  const nav = [
    { href: '/courses', label: t.catalog },
    { href: '/categories', label: t.topics },
    { href: '/compare', label: t.compare },
  ];
  return (
    <header className="shell-band on-shell bg-shell text-shell-foreground">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-8 gap-y-1 px-4 py-2 sm:h-[4.5rem] sm:flex-nowrap sm:py-0">
        <Link
          href={localePath(locale, '/')}
          className="flex h-12 items-center gap-2 text-[1.375rem] font-bold tracking-tight"
        >
          <Seal />
          CourseHub
        </Link>
        <nav
          aria-label={t.main}
          className="order-last -mx-1 flex w-full gap-1 sm:order-none sm:w-auto"
        >
          {/* reads the pathname for the current page: a dynamic API, its own boundary */}
          <Suspense fallback={<NavLinks items={nav} static />}>
            <NavLinks items={nav} />
          </Suspense>
        </nav>
        <Suspense fallback={<div className="hidden flex-1 md:block" />}>
          <HeaderSearch />
        </Suspense>
        <div className="ml-auto flex items-center gap-1">
          {/* reads the current address and query: a dynamic API, its own boundary */}
          <Suspense
            fallback={
              <LanguageSwitchFallback locale={locale} className={switchClass} />
            }
          >
            <LanguageSwitch className={switchClass} />
          </Suspense>
          <Suspense fallback={null}>
            <UserMenu />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
