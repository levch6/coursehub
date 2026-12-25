import type { Metadata } from 'next';
import Link from '@/components/link';

import { categoryName, localePath, type Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { getLocale } from '@/i18n/server';
import { getCategories } from '@/lib/api';
import { formatter } from '@/lib/format';
import { byTopic } from '@/lib/order';
import { languageAlternates } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return {
    title: messages[locale].categories.title,
    description: messages[locale].categories.description,
    alternates: languageAlternates(locale, '/categories'),
  };
}

/** Rendered whole before the response starts, so the topic links work without JavaScript. */
export const instant = false;

export default async function CategoriesPage() {
  const locale = await getLocale();
  const t = messages[locale].categories;
  return (
    <main className="mx-auto max-w-7xl px-4 pt-10 pb-4 sm:px-6">
      <h1 className="text-[2rem] leading-tight font-semibold tracking-[-0.04em] sm:text-[2.75rem]">
        {t.title}
      </h1>
      <p className="mt-3 max-w-prose text-muted">{t.lead}</p>
      <Tree locale={locale} />
    </main>
  );
}

async function Tree({ locale }: { locale: Locale }) {
  const name = (c: { name: string; nameEn: string }) => categoryName(c, locale);
  const catalog = localePath(locale, '/courses');
  const sections = (await getCategories())
    .filter((c) => c.count > 0)
    .toSorted(byTopic(locale));
  return (
    <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {sections.map((section) => {
        const children = section.children
          .filter((c) => c.count > 0)
          .toSorted(byTopic(locale));
        return (
          <li
            key={section.slug}
            className="rounded-2xl border border-line bg-surface p-5"
          >
            <h2 className="text-lg leading-snug font-semibold tracking-[-0.015em]">
              <Link
                href={`${catalog}?category=${section.slug}`}
                className="underline-offset-4 hover:underline"
              >
                {name(section)}
              </Link>
            </h2>
            <p className="mt-0.5 font-mono text-[0.8125rem] text-dim">
              {formatter(locale).courses(section.count)}
            </p>
            {children.length > 0 && (
              <ul className="mt-4 divide-y divide-line border-t border-line">
                {children.map((child) => (
                  <li key={child.slug}>
                    <Link
                      href={`${catalog}?category=${child.slug}`}
                      className="flex min-h-10 items-center justify-between gap-3 py-1.5 text-muted transition-colors hover:text-foreground"
                    >
                      {name(child)}
                      <span className="font-mono text-xs text-dim tabular-nums">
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
