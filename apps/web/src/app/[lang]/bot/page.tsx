import type { Metadata } from 'next';
import { LegalPage } from '@/components/legal-page';
import { BOT } from '@/content/bot';
import { getLocale } from '@/i18n/server';
import { languageAlternates } from '@/lib/seo';

/** The page the scraper's User-Agent links to, for the owners of the sites it reads. */
export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const doc = BOT[locale];
  return {
    title: doc.title,
    description: doc.summary[0],
    alternates: languageAlternates(locale, '/bot'),
  };
}

export default async function BotPage() {
  const locale = await getLocale();
  return <LegalPage doc={BOT[locale]} locale={locale} />;
}
