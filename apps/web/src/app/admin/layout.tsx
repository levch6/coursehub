import Link from 'next/link';
import type { ReactNode } from 'react';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <nav className="mb-6 flex gap-4 text-sm">
        <Link href="/admin" className="font-semibold">
          Адмінка
        </Link>
        <Link
          href="/admin/platforms/new"
          className="text-muted hover:text-foreground"
        >
          Нове джерело
        </Link>
        <Link
          href="/admin/categories"
          className="text-muted hover:text-foreground"
        >
          Незіставлені категорії
        </Link>
      </nav>
      {children}
    </main>
  );
}
