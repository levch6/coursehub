import Link from './link';
import { Suspense } from 'react';
import { localePath, type Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { LogoMark } from './icons';
import { LanguageSwitch, LanguageSwitchFallback } from './language-switch';
import { HeaderSearch, NavLinks } from './site-nav';
import { ThemeSwitch } from './theme-switch';
import { UserMenu } from './user-menu';

export function SiteHeader({ locale }: { locale: Locale }) {
  const t = messages[locale].nav;
  // logical paths: the links add the language prefix
  const nav = [
    { href: '/courses', label: t.catalog },
    { href: '/categories', label: t.topics },
    { href: '/compare', label: t.compare },
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-[var(--glass)] backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-0.5 px-4 py-2 sm:px-6 lg:h-16 lg:flex-nowrap lg:py-0">
        <Link
          href={localePath(locale, '/')}
          className="flex h-11 items-center gap-2.5 text-[1.0625rem] font-semibold tracking-tight"
        >
          <LogoMark />
          {/* the narrowest phones keep the mark: the account links need the room */}
          <span className="max-[25rem]:sr-only">CourseHub</span>
        </Link>
        {/* below lg the navigation and the search go to a second row */}
        <div aria-hidden className="order-1 w-full lg:hidden" />
        <nav
          aria-label={t.main}
          className="order-2 -mx-2 flex gap-0.5 text-[0.9375rem] lg:order-none"
        >
          {/* reads the pathname for the current page: a dynamic API, its own boundary */}
          <Suspense fallback={<NavLinks items={nav} static />}>
            <NavLinks items={nav} />
          </Suspense>
        </nav>
        <Suspense fallback={null}>
          <HeaderSearch />
        </Suspense>
        <div className="ml-auto flex items-center gap-1.5 text-[0.9375rem]">
          <ThemeSwitch className="grid size-9 place-items-center rounded-lg border border-line-2 text-muted transition-colors hover:border-line-3 hover:text-foreground" />
          {/* reads the current address and query: a dynamic API, its own boundary */}
          <Suspense fallback={<LanguageSwitchFallback locale={locale} />}>
            <LanguageSwitch />
          </Suspense>
          <Suspense fallback={null}>
            <UserMenu />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
