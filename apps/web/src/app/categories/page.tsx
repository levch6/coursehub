import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { getCategories } from '@/lib/api';
import { coursesCount } from '@/lib/format';

export const metadata: Metadata = { title: 'Теми курсів' };

export default function CategoriesPage() {
  return (
    <main className="mx-auto max-w-7xl px-4 pt-8 pb-4">
      <h1 className="text-[2rem] font-bold tracking-tight">Теми курсів</h1>
      <p className="mt-1 max-w-prose text-muted">
        Одне дерево тем для всіх платформ: категорії Coursera, Udemy, edX,
        Prometheus, EdEra, Projector і Дія.Освіти зведені до спільних розділів.
      </p>
      <Suspense
        fallback={
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <div
                key={i}
                className="h-48 animate-pulse rounded-[4px] bg-border/30"
              />
            ))}
          </div>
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
    <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {sections.map((section) => {
        const children = section.children.filter((c) => c.count > 0);
        return (
          <li
            key={section.slug}
            className="rounded-[4px] border border-border-strong bg-card p-5"
          >
            <h2 className="text-lg leading-snug font-bold">
              <Link
                href={`/courses?category=${section.slug}`}
                className="hover:underline"
              >
                {section.name}
              </Link>
            </h2>
            <p className="text-muted">{coursesCount(section.count)}</p>
            {children.length > 0 && (
              <ul className="mt-3 divide-y divide-border border-t border-border">
                {children.map((child) => (
                  <li key={child.slug}>
                    <Link
                      href={`/courses?category=${child.slug}`}
                      className="flex min-h-10 items-center justify-between gap-3 py-1.5 hover:underline"
                    >
                      {child.name}
                      <span className="text-sm text-muted tabular-nums">
                        {child.count}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
