import Link from 'next/link';
import { connection } from 'next/server';
import { Fragment, Suspense, type ReactNode } from 'react';
import {
  PLACEHOLDER,
  SOURCE_URL,
  type LegalBlock,
  type LegalDocument,
} from '@/content/legal';
import { localePath, type Locale } from '@/i18n/locales';

const link = 'underline underline-offset-2 hover:text-foreground';

/** A legal page: the title and date at once, the text once the server's settings are read. */
export function LegalPage({
  doc,
  locale,
}: {
  doc: LegalDocument;
  locale: Locale;
}) {
  return (
    <main className="mx-auto max-w-3xl px-4 pt-10 pb-8 sm:px-6">
      <h1 className="text-[2rem] leading-tight font-semibold tracking-[-0.04em]">
        {doc.title}
      </h1>
      <p className="mt-2 text-sm text-dim">{doc.updated}</p>
      <Suspense
        fallback={
          <div className="mt-8 h-96 animate-pulse rounded-2xl bg-surface-2" />
        }
      >
        <LegalBody doc={doc} locale={locale} />
      </Suspense>
    </main>
  );
}

/** Who runs the site and where to write: the server's settings, read per request. */
async function LegalBody({
  doc,
  locale,
}: {
  doc: LegalDocument;
  locale: Locale;
}) {
  await connection();
  const owner =
    (locale === 'en' && process.env.SITE_OWNER_LATIN) ||
    process.env.SITE_OWNER ||
    'CourseHub';
  const mail = (address: string | undefined, key: number) =>
    address ? (
      <a key={key} href={`mailto:${address}`} className={link}>
        {address}
      </a>
    ) : (
      <Fragment key={key}>—</Fragment>
    );

  const fill = (text: string): ReactNode =>
    text.split(PLACEHOLDER).map((part, i) => {
      if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
      if (part === '{owner}') return <Fragment key={i}>{owner}</Fragment>;
      if (part === '{email}') return mail(process.env.PRIVACY_EMAIL, i);
      if (part === '{contact}') return mail(process.env.CONTACT_EMAIL, i);
      const [page, words] = part.slice(1, -1).split(':');
      if (page === 'source') {
        return (
          <a key={i} href={SOURCE_URL} className={link}>
            {words}
          </a>
        );
      }
      return (
        <Link key={i} href={localePath(locale, `/${page}`)} className={link}>
          {words}
        </Link>
      );
    });

  const block = (item: LegalBlock, i: number) => {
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
          {doc.summaryTitle}
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 leading-relaxed">
          {doc.summary.map((entry, i) => (
            <li key={i}>{fill(entry)}</li>
          ))}
        </ul>
      </section>
      {doc.sections.map((section) => (
        <section key={section.title} className="space-y-4">
          <h2 className="text-xl font-semibold tracking-[-0.02em]">
            {section.title}
          </h2>
          {section.blocks.map((item, i) => block(item, i))}
        </section>
      ))}
    </div>
  );
}
