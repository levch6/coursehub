import Link from 'next/link';
import { localePath } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { getLocale } from '@/i18n/server';

export default async function NotFound() {
  const locale = await getLocale();
  const t = messages[locale].errors;
  return (
    <main className="mx-auto max-w-xl px-4 py-24 text-center">
      <p className="text-6xl font-bold tracking-tight text-border-strong">
        404
      </p>
      <h1 className="mt-4 text-[2rem] font-bold tracking-tight">
        {t.notFound}
      </h1>
      <p className="mt-2 text-muted">{t.notFoundLead}</p>
      <Link
        href={localePath(locale, '/courses')}
        className="mt-8 inline-flex h-12 items-center rounded-lg bg-accent px-6 font-bold text-accent-foreground transition-opacity hover:opacity-90"
      >
        {t.toCatalog}
      </Link>
    </main>
  );
}
