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
  return (
    <Link
      href={stay ? '/login' : `/login?next=${encodeURIComponent(here)}`}
      className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-accent-foreground hover:opacity-90"
    >
      Увійти
    </Link>
  );
}
