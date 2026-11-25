'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';

/** "Увійти" that brings the visitor back to the page they were on. */
export function LoginLink() {
  const pathname = usePathname();
  const params = useSearchParams();
  const here = params.size > 0 ? `${pathname}?${params}` : pathname;
  // no way back to the account pages: a reset link carries its token in the URL
  const stay = [
    '/',
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
  ].includes(pathname);
  // the sign-in pages are the form itself: no second way in on top of it
  if (pathname === '/login' || pathname === '/register') return null;
  return (
    <Link
      href={stay ? '/login' : `/login?next=${encodeURIComponent(here)}`}
      className="flex h-10 items-center rounded-lg border border-shell-foreground/60 px-4 text-sm font-bold text-shell-foreground transition-colors duration-150 hover:bg-shell-foreground hover:text-shell"
    >
      Увійти
    </Link>
  );
}
