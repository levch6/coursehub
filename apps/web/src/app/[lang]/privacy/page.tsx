import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Fragment, Suspense, type ReactNode } from 'react';
import { PRIVACY, type PrivacyBlock } from '@/content/privacy';
import type { Locale } from '@/i18n/locales';
import { getLocale } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = PRIVACY[await getLocale()];
  return { title: t.title, description: t.summary[0] };
}

export default async function PrivacyPage() {
  const locale = await getLocale();
  const t = PRIVACY[locale];
  return (
    <main className="mx-auto max-w-3xl px-4 pt-10 pb-8 sm:px-6">
      <h1 className="text-[2rem] leading-tight font-semibold tracking-[-0.04em]">
        {t.title}
      </h1>
      <p className="mt-2 text-sm text-dim">{t.updated}</p>
      <Suspense
        fallback={
          <div className="mt-8 h-96 animate-pulse rounded-2xl bg-surface-2" />
        }
      >
        <Policy locale={locale} />
      </Suspense>
    </main>
  );
}

/** Who the controller is and where to write: the server's settings, read per request. */
async function Policy({ locale }: { locale: Locale }) {
  await connection();
  const owner =
    (locale === 'en' && process.env.SITE_OWNER_LATIN) ||
    process.env.SITE_OWNER ||
    'CourseHub';
  const email = process.env.CONTACT_EMAIL ?? '';
  const t = PRIVACY[locale];

  const fill = (text: string): ReactNode =>
    text.split(/(\{owner\}|\{email\})/).map((part, i) =>
      part === '{owner}' ? (
        <Fragment key={i}>{owner}</Fragment>
      ) : part === '{email}' ? (
        email ? (
          <a
            key={i}
            href={`mailto:${email}`}
            className="underline underline-offset-2 hover:text-foreground"
          >
            {email}
          </a>
        ) : (
          <Fragment key={i}>—</Fragment>
        )
      ) : (
        <Fragment key={i}>{part}</Fragment>
      ),
    );

  const block = (item: PrivacyBlock, i: number) => {
    if (typeof item === 'string') {
      return (
        <p key={i} className="leading-relaxed">
          {fill(item)}
        </p>
      );
    }
    if ('list' in item) {
      return (
        <ul key={i} className="list-disc space-y-1.5 pl-5 leading-relaxed">
          {item.list.map((entry, j) => (
            <li key={j}>{fill(entry)}</li>
          ))}
        </ul>
      );
    }
    const { head, rows } = item.table;
    return (
      <Fragment key={i}>
        {/* a phone gets one card per row, each cell under its column's name */}
        <div className="space-y-3 sm:hidden">
          {rows.map((row, j) => (
            <dl
              key={j}
              className="space-y-2 rounded-xl border border-line p-4 text-sm"
            >
              {row.map((cell, k) => (
                <div key={k}>
                  <dt className="text-dim">{head[k]}</dt>
                  <dd className="leading-relaxed">{fill(cell)}</dd>
                </div>
              ))}
            </dl>
          ))}
        </div>
        <div className="hidden overflow-hidden rounded-xl border border-line sm:block">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-surface-2 text-left">
                {head.map((cell) => (
                  <th key={cell} scope="col" className="p-3 font-semibold">
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, j) => (
                <tr key={j} className="border-t border-line align-top">
                  {row.map((cell, k) => (
                    <td key={k} className="p-3 leading-relaxed">
                      {fill(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Fragment>
    );
  };

  return (
    <div className="mt-8 space-y-10">
      <section className="rounded-2xl border border-line bg-surface p-6">
        <h2 className="mb-3 text-lg font-semibold tracking-[-0.015em]">
          {t.summaryTitle}
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 leading-relaxed">
          {t.summary.map((entry, i) => (
            <li key={i}>{fill(entry)}</li>
          ))}
        </ul>
      </section>
      {t.sections.map((section) => (
        <section key={section.title} className="space-y-4">
          <h2 className="text-xl font-semibold tracking-[-0.02em]">
            {section.title}
          </h2>
          {section.blocks.map(block)}
        </section>
      ))}
    </div>
  );
}
