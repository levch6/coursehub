import Link from 'next/link';
import { Suspense, type CSSProperties } from 'react';
import { HeaderSearch, NavLinks } from './site-nav';
import { UserMenu } from './user-menu';

const NAV = [
  { href: '/courses', label: 'Каталог' },
  { href: '/categories', label: 'Теми' },
  { href: '/compare', label: 'Порівняння' },
];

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

export function SiteHeader() {
  return (
    <header className="shell-band on-shell bg-shell text-shell-foreground">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-8 gap-y-1 px-4 py-2 sm:h-[4.5rem] sm:flex-nowrap sm:py-0">
        <Link
          href="/"
          className="flex h-12 items-center gap-2 text-[1.375rem] font-bold tracking-tight"
        >
          <Seal />
          CourseHub
        </Link>
        <nav
          aria-label="Основна навігація"
          className="order-last -mx-1 flex w-full gap-1 sm:order-none sm:w-auto"
        >
          {/* reads the pathname for the current page: a dynamic API, its own boundary */}
          <Suspense fallback={<NavLinks items={NAV} static />}>
            <NavLinks items={NAV} />
          </Suspense>
        </nav>
        <Suspense fallback={<div className="hidden flex-1 md:block" />}>
          <HeaderSearch />
        </Suspense>
        <div className="ml-auto">
          <Suspense fallback={null}>
            <UserMenu />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
