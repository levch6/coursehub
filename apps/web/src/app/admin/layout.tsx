import type { ReactNode } from 'react';
import { Suspense } from 'react';
import { NavLinks } from '@/components/site-nav';

const SECTIONS = [
  { href: '/admin', label: 'Огляд' },
  { href: '/admin/platforms/new', label: 'Нове джерело' },
  { href: '/admin/categories', label: 'Незіставлені категорії' },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto max-w-7xl px-4 pt-8 pb-4">
      <h1 className="text-[2rem] font-bold tracking-tight">Адмінка</h1>
      <nav
        aria-label="Розділи адмінки"
        className="mt-3 mb-8 flex flex-wrap gap-1 border-b border-border pb-2"
      >
        <Suspense fallback={<NavLinks items={SECTIONS} tone="page" static />}>
          <NavLinks items={SECTIONS} tone="page" exact />
        </Suspense>
      </nav>
      {children}
    </main>
  );
}
