import type { Metadata } from 'next';
import Link from '@/components/link';
import { AsciiEcho } from '@/components/ascii';
import { localePath } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { getLocale } from '@/i18n/server';

/** Next takes the 404's title from here, not from the page that was not found. */
export async function generateMetadata(): Promise<Metadata> {
  return { title: messages[await getLocale()].errors.notFound };
}

export default async function NotFound() {
  const locale = await getLocale();
  const t = messages[locale].errors;
  return (
    <main className="mx-auto max-w-2xl px-4 py-20 text-center">
      <div className="ascii-echo cursor-crosshair">
        <AsciiEcho text="404" rows={11} cell={11} />
      </div>
      <h1 className="mt-6 text-[2rem] leading-tight font-semibold tracking-[-0.04em]">
        {t.notFound}
      </h1>
      <p className="mt-3 text-muted">{t.notFoundLead}</p>
      <Link
        href={localePath(locale, '/courses')}
        className="mt-8 inline-flex h-11 items-center rounded-xl bg-foreground px-5 font-medium text-background transition-colors hover:bg-primary-hover"
      >
        {t.toCatalog}
      </Link>
    </main>
  );
}
