import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { getCategories } from '@/lib/api';
import { coursesCount } from '@/lib/format';

export const metadata: Metadata = { title: 'Теми курсів' };

export default function CategoriesPage() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-2xl font-bold tracking-tight">Теми курсів</h1>
      <p className="mt-1 text-sm text-muted">
        Єдине дерево тем для всіх платформ: категорії Coursera, Udemy, edX,
        Prometheus та EdEra зведені до спільних розділів.
      </p>
      <Suspense
        fallback={
          <div className="mt-6 h-96 animate-pulse rounded-xl bg-card" />
        }
      >
        <Tree />
      </Suspense>
    </main>
  );
}

async function Tree() {
  const sections = (await getCategories()).filter((c) => c.count > 0);
  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {sections.map((section) => (
        <section
          key={section.slug}
          className="rounded-xl border border-border bg-card p-5"
        >
          <Link
            href={`/courses?category=${section.slug}`}
            className="font-semibold hover:text-accent"
          >
            {section.name}
          </Link>
          <p className="text-sm text-muted">{coursesCount(section.count)}</p>
          {section.children.some((c) => c.count > 0) && (
            <ul className="mt-3 space-y-1 text-sm">
              {section.children
                .filter((c) => c.count > 0)
                .map((child) => (
                  <li key={child.slug} className="flex justify-between gap-2">
                    <Link
                      href={`/courses?category=${child.slug}`}
                      className="hover:text-accent"
                    >
                      {child.name}
                    </Link>
                    <span className="text-muted">{child.count}</span>
                  </li>
                ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
