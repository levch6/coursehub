import type { Metadata } from 'next';
import Link from 'next/link';

import { categoryName, localePath, type Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { getLocale } from '@/i18n/server';
import { getCategories } from '@/lib/api';
import { formatter } from '@/lib/format';

export async function generateMetadata(): Promise<Metadata> {
  return { title: messages[await getLocale()].categories.title };
}

/** Rendered whole before the response starts, so the topic links work without JavaScript. */
export const instant = false;

export default async function CategoriesPage() {
  const locale = await getLocale();
  const t = messages[locale].categories;
  return (
    <main className="mx-auto max-w-7xl px-4 pt-8 pb-4">
      <h1 className="text-[2rem] font-bold tracking-tight">{t.title}</h1>
      <p className="mt-1 max-w-prose text-muted">{t.lead}</p>
      <Tree locale={locale} />
    </main>
  );
}

async function Tree({ locale }: { locale: Locale }) {
  const name = (c: { name: string; nameEn: string }) => categoryName(c, locale);
  const catalog = localePath(locale, '/courses');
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
                href={`${catalog}?category=${section.slug}`}
                className="hover:underline"
              >
                {name(section)}
              </Link>
            </h2>
            <p className="text-muted">
              {formatter(locale).courses(section.count)}
            </p>
            {children.length > 0 && (
              <ul className="mt-3 divide-y divide-border border-t border-border">
                {children.map((child) => (
                  <li key={child.slug}>
                    <Link
                      href={`${catalog}?category=${child.slug}`}
                      className="flex min-h-10 items-center justify-between gap-3 py-1.5 hover:underline"
                    >
                      {name(child)}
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
