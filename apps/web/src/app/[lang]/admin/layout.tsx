import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Suspense } from 'react';
import { NavLinks } from '@/components/site-nav';
import { messages } from '@/i18n/messages';
import { getLocale } from '@/i18n/server';
import { NOINDEX } from '@/lib/seo';

export const metadata: Metadata = { robots: NOINDEX };

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const t = messages[await getLocale()].admin;
  const sections = [
    { href: '/admin', label: t.sections.overview },
    { href: '/admin/platforms/new', label: t.sections.newSource },
    { href: '/admin/categories', label: t.sections.unmapped },
  ];
  return (
    <main className="mx-auto max-w-7xl px-4 pt-8 pb-4">
      <h1 className="text-[2rem] font-semibold tracking-tight">{t.title}</h1>
      <nav
        aria-label={t.sectionsLabel}
        className="mt-3 mb-8 flex flex-wrap gap-1 border-b border-line pb-2"
      >
        <Suspense fallback={<NavLinks items={sections} tone="page" static />}>
          <NavLinks items={sections} tone="page" exact />
        </Suspense>
      </nav>
      {children}
    </main>
  );
}
