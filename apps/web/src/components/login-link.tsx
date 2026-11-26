'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useLocalePath, useMessages, usePagePath } from '@/i18n/client';

/** "Увійти" that brings the visitor back to the page they were on. */
export function LoginLink() {
  const pathname = usePagePath();
  const link = useLocalePath();
  const t = useMessages().account;
  const params = useSearchParams();
  // `next` is the full address in this language: back to the same page
  const here = link(params.size > 0 ? `${pathname}?${params}` : pathname);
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
      href={
        stay
          ? link('/login')
          : `${link('/login')}?next=${encodeURIComponent(here)}`
      }
      className="flex h-9 items-center rounded-lg px-3 font-medium transition-colors hover:bg-surface-2"
    >
      {t.login}
    </Link>
  );
}
